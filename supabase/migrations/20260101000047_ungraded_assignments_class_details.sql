-- 047 ungraded assignments + class details.
--
-- 1. assignments.points is nullable: NULL means the assignment is UNGRADED (the instructor only
--    reviews and comments; no score exists). Default for new rows is NULL (the app sends 100).
-- 2. A reviewed ungraded submission is status 'graded' with score NULL (the app calls it "Returned").
--    Everything that keys on status = 'graded' (the student can no longer edit, the tasks view, the
--    notification) keeps working. Graded assignments must still carry a score: the trigger enforces it.
-- 3. public.return_assignment() is the ungraded counterpart of grade_assignment(): comment, no score.
-- 4. Grading cannot be switched on/off once any work was graded or returned.
-- 5. classes.description / classes.room, editable by the owner (the class settings screen).

-- ---------------------------------------------------------------- 1. nullable points
alter table public.assignments alter column points drop not null;
alter table public.assignments alter column points drop default;

-- ---------------------------------------------------------------- 2. graded needs a time, not a score
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
     where conrelid = 'public.assignment_submissions'::regclass and contype = 'c'
       and pg_get_constraintdef(oid) ilike '%graded%' and pg_get_constraintdef(oid) ilike '%score IS NOT NULL%'
  loop
    execute format('alter table public.assignment_submissions drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.assignment_submissions
  add constraint asub_graded_has_time check (status <> 'graded' or graded_at is not null);

create or replace function private.check_submission_score() returns trigger
language plpgsql set search_path = '' as $$
declare max_points smallint;
begin
  select points into max_points from public.assignments where id = new.assignment_id;
  if new.score is not null then
    if max_points is null then
      raise exception 'this assignment is not graded, so it cannot have a score' using errcode = '23514';
    end if;
    if new.score > max_points then
      raise exception 'score % exceeds assignment points %', new.score, max_points using errcode = '23514';
    end if;
  elsif new.status = 'graded' and max_points is not null then
    raise exception 'a graded assignment needs a score' using errcode = '23514';
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------- 3. grading RPCs
create or replace function public.grade_assignment(p_assignment_id text, p_student_id uuid, p_score numeric, p_feedback text)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_points smallint; v_exists boolean;
begin
  if not private.is_class_owner(private.assignment_class(p_assignment_id)) then
    raise exception 'not the class owner' using errcode = '42501';
  end if;
  select points, true into v_points, v_exists from public.assignments where id = p_assignment_id and deleted_at is null;
  if v_exists is null then raise exception 'assignment not found' using errcode = 'P0002'; end if;
  if v_points is null then raise exception 'This assignment is ungraded: leave a comment instead.' using errcode = '22023'; end if;
  if p_score is null or p_score < 0 or p_score > v_points then
    raise exception 'The score must be between 0 and %.', v_points using errcode = '22023';
  end if;
  update public.assignment_submissions
     set status = 'graded', score = p_score, feedback = nullif(btrim(coalesce(p_feedback, '')), ''),
         graded_at = now(), graded_by = auth.uid()
   where assignment_id = p_assignment_id and student_id = p_student_id and status <> 'draft';
  if not found then raise exception 'nothing to grade' using errcode = 'P0002'; end if;
end $$;

create function public.return_assignment(p_assignment_id text, p_student_id uuid, p_feedback text)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_points smallint; v_exists boolean;
begin
  if not private.is_class_owner(private.assignment_class(p_assignment_id)) then
    raise exception 'not the class owner' using errcode = '42501';
  end if;
  select points, true into v_points, v_exists from public.assignments where id = p_assignment_id and deleted_at is null;
  if v_exists is null then raise exception 'assignment not found' using errcode = 'P0002'; end if;
  if v_points is not null then raise exception 'This assignment is graded: give a score.' using errcode = '22023'; end if;
  update public.assignment_submissions
     set status = 'graded', score = null, feedback = nullif(btrim(coalesce(p_feedback, '')), ''),
         graded_at = now(), graded_by = auth.uid()
   where assignment_id = p_assignment_id and student_id = p_student_id and status <> 'draft';
  if not found then raise exception 'nothing to review' using errcode = 'P0002'; end if;
end $$;
revoke execute on function public.return_assignment(text, uuid, text) from public, anon;
grant execute on function public.return_assignment(text, uuid, text) to authenticated;

-- The student's notification must not print "You scored null/null" for an ungraded assignment.
create or replace function private.trg_notify_submission() returns trigger
language plpgsql security definer set search_path = '' as $$
declare a public.assignments;
begin
  select * into a from public.assignments where id = new.assignment_id;
  if new.status in ('submitted', 'late') and (tg_op = 'INSERT' or old.status is distinct from new.status) then
    perform private.notify_users(array[private.class_owner_id(a.class_id)], 'grade',
                                 private.person_name(new.student_id) || ' turned in ' || a.title,
                                 private.class_code(a.class_id) || case when new.status = 'late' then ' · Late' else '' end, null);
  elsif new.status = 'graded' and (tg_op = 'INSERT' or old.status is distinct from 'graded' or old.score is distinct from new.score) then
    perform private.notify_users(array[new.student_id], 'grade',
                                 a.title || case when a.points is null then ' reviewed' else ' graded' end,
                                 case when new.score is null then 'Your instructor left a comment'
                                      else 'You scored ' || new.score || '/' || a.points end
                                   || ' · ' || private.class_code(a.class_id),
                                 new.feedback);
  end if;
  return null;
end $$;

-- ---------------------------------------------------------------- 4. edit rules
create or replace function private.assignment_edit_rules() returns trigger
language plpgsql set search_path = '' as $$
declare top numeric;
begin
  if (new.points is null) is distinct from (old.points is null)
     and exists (select 1 from public.assignment_submissions where assignment_id = new.id and status = 'graded') then
    raise exception 'work was already graded or returned; grading cannot be switched on or off' using errcode = '23514';
  end if;
  if new.points is not null and old.points is not null and new.points < old.points then
    select max(score) into top from public.assignment_submissions where assignment_id = new.id;
    if top is not null and new.points < top then
      raise exception 'a student already scored %; points cannot be lower', top using errcode = '23514';
    end if;
  end if;
  if new.due_at is distinct from old.due_at then
    update public.assignment_submissions
       set status = case when submitted_at > new.due_at then 'late'::public.submission_status
                         else 'submitted'::public.submission_status end
     where assignment_id = new.id and status in ('submitted', 'late');
  end if;
  return null;
end $$;

-- ---------------------------------------------------------------- 5. class details
alter table public.classes
  add column description text check (description is null or char_length(description) <= 500),
  add column room        text check (room is null or char_length(room) <= 40);
grant update (description, room) on public.classes to authenticated;
