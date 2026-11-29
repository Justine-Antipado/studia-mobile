-- 048 live updates: every screen of the app and the admin portal refreshes by itself.
--
-- WHY A SIGNAL TABLE and not Realtime on the data tables themselves:
--   * the admin has no direct SELECT on most tables (migration 008 onwards), so Realtime, which
--     respects RLS, would deliver nothing to the portal;
--   * a DELETE event cannot be checked against RLS, and a soft delete hides the row from the very
--     people who need to hear about it;
--   * one subscription per client instead of twenty.
--
-- public.data_signals holds one row per (user, scope). A trigger on each table bumps the rows of the
-- people who can see the change. The row carries no data: the client just refetches through the same
-- RLS-protected reads it already uses.

create table public.data_signals (
  user_id    uuid not null references public.users (id) on delete cascade,
  scope      text not null,
  version    bigint not null default 1,
  changed_at timestamptz not null default now(),
  primary key (user_id, scope)
);
alter table public.data_signals enable row level security;

create policy signals_select_own on public.data_signals for select to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.data_signals from anon, authenticated;
grant select on public.data_signals to authenticated;

alter publication supabase_realtime add table public.data_signals;

-- ---------------------------------------------------------------- recipients
create function private.admin_ids() returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(id), '{}') from public.users where role = 'admin'
$$;

/** The instructor, the students still enrolled, and the admin. Empty for an unknown class. */
create function private.class_audience(cid text) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(x.id), '{}') from (
    select c.instructor_id as id from public.classes c where c.id = cid
    union
    select e.student_id from public.class_enrollments e where e.class_id = cid and e.left_at is null
    union
    select u.id from public.users u where u.role = 'admin' and cid is not null
  ) x
$$;

create function private.class_instructor(cid text) returns uuid
language sql stable security definer set search_path = '' as $$
  select instructor_id from public.classes where id = cid
$$;

/**
 * Bump the signal of each recipient. Repeats inside one transaction are skipped, rows are taken in a
 * fixed order (fewer deadlocks), and a failure is swallowed: a screen that refreshes late is better
 * than a submission that is refused because of its own notification.
 */
create function private.signal(p_users uuid[], p_scope text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.data_signals as s (user_id, scope)
  select u.id, p_scope from public.users u where u.id = any (p_users) order by u.id
  on conflict (user_id, scope) do update
    set version = s.version + 1, changed_at = now()
    where s.changed_at <> now();
exception when others then
  raise warning 'data signal (%) failed: %', p_scope, sqlerrm;
end $$;

revoke execute on function private.admin_ids(), private.class_audience(text), private.class_instructor(text),
  private.signal(uuid[], text) from public, anon, authenticated;

-- ---------------------------------------------------------------- one trigger function
create function private.trg_signal() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r   jsonb;
  o   jsonb;
  cid text;
  sid uuid;
begin
  if tg_op = 'DELETE' then r := to_jsonb(old); else r := to_jsonb(new); end if;
  if tg_op = 'UPDATE' then o := to_jsonb(old); end if;

  begin
    case tg_table_name
      when 'classes' then
        perform private.signal(
          private.class_audience(r->>'id') || (r->>'instructor_id')::uuid, 'classes');
      when 'class_enrollments' then
        -- the student is added by hand: one who has just left is no longer in the audience
        perform private.signal(
          private.class_audience(r->>'class_id') || (r->>'student_id')::uuid, 'classes');
      when 'announcements' then
        perform private.signal(private.class_audience(r->>'class_id'), 'announcements');
      when 'announcement_comments' then
        perform private.signal(
          private.class_audience(private.announcement_class(r->>'announcement_id')), 'announcements');
      when 'materials' then
        perform private.signal(private.class_audience(r->>'class_id'), 'materials');
      when 'material_transcript_lines', 'material_objectives', 'material_summaries' then
        perform private.signal(
          private.class_audience(private.material_class(r->>'material_id')), 'materials');
      when 'material_views' then
        -- Only a first view or a completion. Re-opening a lesson updates last_seen_at, and signalling
        -- that would loop: refresh -> lesson read -> view recorded -> refresh.
        if tg_op <> 'UPDATE' or (o->'completed_at') is distinct from (r->'completed_at') then
          cid := private.material_class(r->>'material_id');
          perform private.signal(
            array[(r->>'student_id')::uuid, private.class_instructor(cid)], 'progress');
        end if;
      when 'assignments' then
        perform private.signal(private.class_audience(r->>'class_id'), 'assignments');
      when 'assignment_attachments' then
        perform private.signal(
          private.class_audience(private.assignment_class(r->>'assignment_id')), 'assignments');
      when 'assignment_submissions' then
        cid := private.assignment_class(r->>'assignment_id');
        sid := (r->>'student_id')::uuid;
        perform private.signal(
          private.admin_ids() || array[sid, private.class_instructor(cid)], 'submissions');
      when 'quizzes' then
        perform private.signal(private.class_audience(r->>'class_id'), 'quizzes');
      when 'quiz_attempts' then
        select class_id into cid from public.quizzes where id = r->>'quiz_id';
        sid := (r->>'student_id')::uuid;
        perform private.signal(
          private.admin_ids() || array[sid, private.class_instructor(cid)], 'submissions');
      when 'student_task_overrides', 'planner_weeks', 'planner_exams' then
        perform private.signal(array[(r->>'student_id')::uuid], 'planner');
      when 'planner_blocks' then
        select student_id into sid from public.planner_weeks where id = r->>'week_id';
        perform private.signal(array[sid], 'planner');
      when 'notifications' then
        perform private.signal(array[(r->>'user_id')::uuid], 'notifications');
      when 'users' then
        -- sign-in bookkeeping is not a change anyone needs to see
        if tg_op = 'UPDATE'
           and (o - array['last_active_at', 'updated_at', 'failed_login_count', 'locked_until'])
             = (r - array['last_active_at', 'updated_at', 'failed_login_count', 'locked_until']) then
          return null;
        end if;
        sid := (r->>'id')::uuid;
        perform private.signal(private.admin_ids(), 'users');
        perform private.signal(array[sid], 'account');
        -- a new name or photo shows on class lists
        if tg_op = 'UPDATE' and ((o->>'full_name') is distinct from (r->>'full_name')
                                 or (o->>'avatar_path') is distinct from (r->>'avatar_path')) then
          perform private.signal(array(
            select private.class_instructor(e.class_id) from public.class_enrollments e
             where e.student_id = sid and e.left_at is null
            union
            select e2.student_id from public.class_enrollments e1
              join public.class_enrollments e2 on e2.class_id = e1.class_id and e2.left_at is null
             where e1.student_id = sid and e1.left_at is null
            union
            select e.student_id from public.classes c
              join public.class_enrollments e on e.class_id = c.id and e.left_at is null
             where c.instructor_id = sid
          ), 'classes');
        end if;
      when 'platform_announcements' then
        perform private.signal(private.admin_ids(), 'campus');
      when 'settings' then
        -- the legal text is shown on phones; every other section is the admin's own
        if r->>'section' = 'legal' then
          perform private.signal(array(select id from public.users where status = 'active'), 'settings');
        else
          perform private.signal(private.admin_ids(), 'settings');
        end if;
      when 'audit_log', 'login_attempts' then
        perform private.signal(private.admin_ids(), 'security');
      when 'ai_requests' then
        perform private.signal(private.admin_ids(), 'ai');
      when 'push_tokens' then
        perform private.signal(private.admin_ids(), 'push');
      else
        null;
    end case;
  exception when others then
    raise warning 'data signal for % failed: %', tg_table_name, sqlerrm;
  end;

  -- BEFORE DELETE must hand the row back or the delete is silently cancelled
  if tg_when = 'BEFORE' then return old; end if;
  return null;
end $$;

-- ---------------------------------------------------------------- triggers
do $$
declare t text;
begin
  foreach t in array array[
    'class_enrollments', 'announcements', 'announcement_comments', 'materials', 'material_objectives',
    'material_summaries', 'material_views', 'assignments', 'assignment_attachments',
    'assignment_submissions', 'quizzes', 'quiz_attempts', 'student_task_overrides', 'planner_weeks',
    'planner_blocks', 'planner_exams', 'notifications', 'users', 'platform_announcements', 'settings'
  ] loop
    execute format(
      'create trigger trg_signal after insert or update or delete on public.%I
         for each row execute function private.trg_signal()', t);
  end loop;
end $$;

-- a hard delete has to read the enrolments before the cascade removes them
create trigger trg_signal after insert or update on public.classes
  for each row execute function private.trg_signal();
create trigger trg_signal_delete before delete on public.classes
  for each row execute function private.trg_signal();

-- a transcript is replaced line by line: its first line speaks for all of them
create trigger trg_signal after insert on public.material_transcript_lines
  for each row when (new.start_sec = 0) execute function private.trg_signal();

-- append-only or chatty tables: only the events the portal shows
create trigger trg_signal after insert on public.audit_log
  for each row execute function private.trg_signal();
create trigger trg_signal after insert on public.login_attempts
  for each row execute function private.trg_signal();
create trigger trg_signal after insert or update on public.ai_requests
  for each row execute function private.trg_signal();
create trigger trg_signal after insert or delete on public.push_tokens
  for each row execute function private.trg_signal();
