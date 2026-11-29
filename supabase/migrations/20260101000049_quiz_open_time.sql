-- 049 quiz open time: a quiz can open at a set time, can be posted to several classes in one go,
-- and its questions are only readable once the student has pressed Start.
--
--   quizzes.opens_at        no attempt can be opened before this (null = open as soon as published)
--   quiz_attempts trigger   enforces it for every path that creates an attempt (start_quiz, submit_quiz)
--   quiz_questions/options  a student reads them only after an attempt exists. Before this, a timed
--                           quiz could be read through the API without ever starting the clock.
--   quiz_question_counts    what the Start screen shows while the questions are still hidden
--   save_quiz_to_classes    one copy per class, all saved or none. Each copy has its own schedule,
--                           attempts and grades, so class access rules do not change.
--
-- EXISTING DATA. opens_at is null everywhere, so published quizzes stay open.

alter table public.quizzes
  add column opens_at timestamptz;

alter table public.quizzes
  add constraint quizzes_opens_before_due check (opens_at is null or due_at is null or opens_at < due_at);

-- ---------------------------------------------------------------- 1. no attempt before opens_at
create function private.check_quiz_open() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.quizzes where id = new.quiz_id and opens_at is not null and now() < opens_at) then
    raise exception 'this quiz is not open yet' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger trg_attempt_open before insert on public.quiz_attempts
  for each row execute function private.check_quiz_open();

-- ---------------------------------------------------------------- 2. questions after Start only
create function private.can_read_quiz_questions(qid text) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.can_read_quiz(qid)
     and (private.is_class_owner(private.quiz_class(qid))
          or exists (select 1 from public.quiz_attempts a
                     where a.quiz_id = qid and a.student_id = (select auth.uid())))
$$;
grant execute on function private.can_read_quiz_questions(text) to authenticated, service_role;

drop policy qq_select on public.quiz_questions;
create policy qq_select on public.quiz_questions for select to authenticated
  using (private.can_read_quiz_questions(quiz_id));
drop policy qo_select on public.quiz_options;
create policy qo_select on public.quiz_options for select to authenticated
  using (private.can_read_quiz_questions(private.question_quiz(question_id)));

create function public.quiz_question_counts(p_class_id text)
returns table (quiz_id text, question_count int, total_points int)
language sql stable security definer set search_path = '' as $$
  select q.id, count(qq.id)::int, coalesce(sum(qq.points), 0)::int
  from public.quizzes q
  left join public.quiz_questions qq on qq.quiz_id = q.id
  where q.class_id = p_class_id and q.deleted_at is null and q.status = 'published'
    and private.is_class_member(q.class_id)
  group by q.id
$$;
revoke execute on function public.quiz_question_counts(text) from public, anon;
grant  execute on function public.quiz_question_counts(text) to authenticated;

-- ---------------------------------------------------------------- 3. save_quiz (017) + opens_at
-- p_quiz: {id?, class_id, title, status, source, time_limit_min, opens_at, due_at, allow_late,
--          closes_at, questions: [...]}
create or replace function public.save_quiz(p_quiz jsonb, p_replace_questions boolean default true) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); qid text := nullif(p_quiz ->> 'id', ''); cid text := p_quiz ->> 'class_id';
        pub boolean := (p_quiz ->> 'status') = 'published'; old public.quizzes; qn jsonb; nq text; pos int := 0;
        fresh boolean := false;
begin
  if cid is null or not private.is_class_owner(cid) then
    raise exception 'not the class owner' using errcode = '42501';
  end if;
  if qid is null then
    fresh := true;
    insert into public.quizzes (class_id, title, status, source, time_limit_min, opens_at, due_at, allow_late,
                                closes_at, created_by, published_at)
    values (cid, p_quiz ->> 'title',
            case when pub then 'published' else 'draft' end::public.quiz_status,
            coalesce(p_quiz ->> 'source', 'manual')::public.quiz_source,
            nullif(p_quiz ->> 'time_limit_min', '')::smallint,
            nullif(p_quiz ->> 'opens_at', '')::timestamptz,
            nullif(p_quiz ->> 'due_at', '')::timestamptz,
            coalesce((p_quiz ->> 'allow_late')::boolean, false),
            nullif(p_quiz ->> 'closes_at', '')::timestamptz,
            me, case when pub then now() end)
    returning id into qid;
  else
    select * into old from public.quizzes where id = qid and class_id = cid and deleted_at is null;
    if old.id is null then raise exception 'quiz not found' using errcode = 'P0002'; end if;
    update public.quizzes set
      title = p_quiz ->> 'title',
      status = case when pub then 'published' else 'draft' end::public.quiz_status,
      time_limit_min = nullif(p_quiz ->> 'time_limit_min', '')::smallint,
      -- an app build from before this migration sends no opens_at key: keep what is there
      opens_at = case when p_quiz ? 'opens_at' then nullif(p_quiz ->> 'opens_at', '')::timestamptz else old.opens_at end,
      due_at = nullif(p_quiz ->> 'due_at', '')::timestamptz,
      allow_late = coalesce((p_quiz ->> 'allow_late')::boolean, false),
      closes_at = nullif(p_quiz ->> 'closes_at', '')::timestamptz,
      published_at = case when pub then coalesce(old.published_at, now()) end
    where id = qid;
    if p_replace_questions then delete from public.quiz_questions where quiz_id = qid; end if;
  end if;

  if fresh or p_replace_questions then
    for qn in select * from jsonb_array_elements(coalesce(p_quiz -> 'questions', '[]'::jsonb)) loop
      pos := pos + 1;
      nq := gen_random_uuid()::text;
      insert into public.quiz_questions (id, quiz_id, position, type, prompt, bloom, difficulty, points)
      values (nq, qid, pos, (qn ->> 'type')::public.question_type, qn ->> 'prompt',
              nullif(qn ->> 'bloom', '')::public.bloom_level, nullif(qn ->> 'difficulty', '')::public.difficulty_level,
              coalesce((qn ->> 'points')::smallint, 1));
      if jsonb_typeof(qn -> 'options') = 'array' then
        insert into public.quiz_options (question_id, position, body)
        select nq, (o.ord - 1)::smallint, o.body from jsonb_array_elements_text(qn -> 'options') with ordinality as o(body, ord);
      end if;
      insert into public.quiz_question_keys (question_id, correct_index, correct_answer, rationale)
      values (nq, nullif(qn ->> 'correct_index', '')::smallint, nullif(qn ->> 'correct_answer', ''),
              nullif(qn ->> 'rationale', ''));
    end loop;
  end if;
  return qid;
end $$;

-- ---------------------------------------------------------------- 4. post to several classes
-- New quizzes only. One statement, so a failure on any class rolls back all of them. Ownership is
-- checked by save_quiz for every element. Returns the new ids in the order given.
create function public.save_quiz_to_classes(p_quizzes jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare item jsonb; ids jsonb := '[]'::jsonb;
begin
  if jsonb_typeof(p_quizzes) is distinct from 'array'
     or jsonb_array_length(p_quizzes) not between 1 and 30 then
    raise exception 'choose between 1 and 30 classes' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements(p_quizzes) e where nullif(e ->> 'id', '') is not null)
     or (select count(distinct e ->> 'class_id') from jsonb_array_elements(p_quizzes) e)
        <> jsonb_array_length(p_quizzes) then
    raise exception 'each class may appear once, with a new quiz' using errcode = '22023';
  end if;
  for item in select * from jsonb_array_elements(p_quizzes) loop
    ids := ids || to_jsonb(public.save_quiz(item, true));
  end loop;
  return ids;
end $$;
revoke execute on function public.save_quiz_to_classes(jsonb) from public, anon;
grant  execute on function public.save_quiz_to_classes(jsonb) to authenticated;

-- ---------------------------------------------------------------- 5. "New quiz" notification
create or replace function private.trg_notify_quiz() returns trigger
language plpgsql security definer set search_path = '' as $$
declare fmt constant text := 'Mon DD, YYYY HH12:MI AM'; info text;
begin
  if new.status = 'published' and (tg_op = 'INSERT' or old.status <> 'published') then
    info := concat_ws(' · ',
      case when new.opens_at > now() then 'Opens ' || to_char(new.opens_at at time zone 'Asia/Manila', fmt) end,
      case when new.due_at is not null then 'Due ' || to_char(new.due_at at time zone 'Asia/Manila', fmt) end);
    perform private.notify_users(private.class_student_ids(new.class_id), 'quiz', 'New quiz: ' || new.title,
                                 private.class_code(new.class_id), nullif(info, '') || '.');
  end if;
  return null;
end $$;
