-- 050 identification is scored at submit again, and stays editable by the instructor.
--
-- THE CHANGE. Migration 042 held every attempt with an identification question until the instructor
-- turned it in. Now only an ESSAY question holds the attempt: a quiz of multiple choice and/or
-- identification is final the moment it is submitted, so the student sees the score right away.
--
-- STILL EDITABLE. Nothing changes in grade_quiz_question / release_quiz_grade (042): the instructor
-- can open a released attempt, change an identification answer's points (an accepted alternative
-- answer, a spelling slip) and "Update grade", which re-sums the score and notifies the student.
--
-- EXISTING DATA. Not touched. Attempts already waiting for an instructor keep waiting; only attempts
-- submitted after this migration follow the new rule.
--
-- submit_quiz is the 042 body with one difference: has_essay replaces has_manual.
create or replace function public.submit_quiz(p_quiz_id text, p_answers jsonb, p_started_at timestamptz default null)
returns text
language plpgsql security definer set search_path = '' as $$
declare q public.quizzes; me uuid := auth.uid(); n int; aid text; max_s numeric; auto_s numeric := 0;
        has_essay boolean; r record; idx int; ok boolean; pts numeric;
        a public.quiz_attempts; v_over boolean := false;
        grace constant interval := interval '2 minutes';  -- clock skew, slow upload, a backgrounded app
begin
  select * into q from public.quizzes where id = p_quiz_id and deleted_at is null and status = 'published';
  if q.id is null or not private.is_class_member(q.class_id) then
    raise exception 'quiz not found' using errcode = 'P0002';
  end if;
  select coalesce(sum(points), 0), coalesce(bool_or(type = 'essay'), false)
    into max_s, has_essay
    from public.quiz_questions where quiz_id = q.id;

  -- The attempt start_quiz opened. p_started_at is ignored: it is a client value, and a client may
  -- not decide when its own timer began.
  select * into a from public.quiz_attempts
   where quiz_id = q.id and student_id = me and submitted_at is null
   order by started_at desc limit 1;

  if a.id is null then
    -- No open attempt: an app build that predates start_quiz, so there is no trustworthy start time
    -- and the time limit cannot be enforced for this submission.
    select count(*) into n from public.quiz_attempts where quiz_id = q.id and student_id = me;
    if n >= q.max_attempts then raise exception 'already submitted' using errcode = '23505'; end if;
    insert into public.quiz_attempts (quiz_id, student_id, attempt_no, started_at, max_score)
    values (q.id, me, n + 1, now(), max_s)
    returning * into a;
  else
    v_over := q.time_limit_min is not null
              and now() > a.started_at + make_interval(mins => q.time_limit_min) + grace;
    update public.quiz_attempts set max_score = max_s where id = a.id;  -- questions may have changed
  end if;
  aid := a.id;

  for r in
    select qq.id, qq.type, qq.points, k.correct_index, k.correct_answer,
           (select e from jsonb_array_elements(coalesce(p_answers, '[]'::jsonb)) e
             where e ->> 'question_id' = qq.id limit 1) as el
      from public.quiz_questions qq
      left join public.quiz_question_keys k on k.question_id = qq.id
     where qq.quiz_id = q.id
  loop
    idx := case when (r.el ->> 'index') ~ '^[0-9]{1,3}$' then (r.el ->> 'index')::int end;
    ok := case r.type
            when 'multiple_choice' then idx is not null and idx = r.correct_index
            when 'identification'  then r.correct_answer is not null
                                        and lower(btrim(coalesce(r.el ->> 'text', ''))) = lower(btrim(r.correct_answer))
            else null end;
    pts := case when ok is null then null when ok then r.points else 0 end;
    auto_s := auto_s + coalesce(pts, 0);
    -- Upsert, not insert: the attempt is open before the submit now, and a row may already exist.
    insert into public.quiz_answers (attempt_id, question_id, response_index, response_text, is_correct, awarded_points)
    values (aid, r.id,
            case when r.type = 'multiple_choice' then idx end,
            case when r.type <> 'multiple_choice' then left(r.el ->> 'text', 10000) end,
            ok, pts)
    on conflict (attempt_id, question_id) do update set
      response_index = excluded.response_index,
      response_text  = excluded.response_text,
      is_correct     = excluded.is_correct,
      awarded_points = excluded.awarded_points;
  end loop;

  update public.quiz_attempts
     set submitted_at = now(), score = auto_s, over_time = v_over,
         graded_at = case when has_essay then null else now() end
   where id = aid;
  return aid;
end $$;
