-- 051 AI chat session history: past conversations can be listed, reopened with their files, deleted.
--
-- FILES. A message that carried an attached PDF/image now records it (file_path, file_name), so a
-- reopened conversation shows which file went where and can keep asking about the latest one.
-- Only studia-api (service role) writes these columns: chat_insert is tightened so a client-written
-- row cannot claim a file. The file itself still lives in submissions/<uid>/ai/; studia-api keeps the
-- latest file of each recent conversation instead of only the newest few uploads
-- (studia-api/src/lib/chat-attachment.ts), and deleting a conversation removes its files.
--
-- LISTING. my_ai_chat_sessions() groups the caller's messages by thread. thread_id is stored as
-- "<classId or ~general>:<uuid>" by studia-api. A class conversation is listed only while the caller
-- may still continue it -- the same rule as requireClass in studia-api/src/lib/class-lessons.ts:
-- the class exists, is not deleted, and the caller owns it or is enrolled and has not left.
-- Archived classes count (they are not in the AI dropdown, but the caller is still in them).

alter table public.ai_chat_messages
  add column file_path text check (file_path is null or char_length(file_path) <= 200),
  add column file_name text check (file_name is null or char_length(file_name) <= 200);

drop policy chat_insert on public.ai_chat_messages;
create policy chat_insert on public.ai_chat_messages for insert to authenticated
  with check (user_id = (select auth.uid()) and sender = 'user' and file_path is null and file_name is null);

create function public.my_ai_chat_sessions(p_limit int default 100)
returns table (thread_id text, class_id text, class_label text, title text, last_at timestamptz)
language sql stable security definer set search_path = '' as $$
  with threads as (
    select m.thread_id,
           split_part(m.thread_id, ':', 1) as prefix,
           max(m.created_at) as last_at,
           (array_agg(m.body order by m.created_at) filter (where m.sender = 'user'))[1] as first_question
    from public.ai_chat_messages m
    where m.user_id = (select auth.uid())
      and position(':' in m.thread_id) > 1
    group by m.thread_id
  )
  select t.thread_id,
         nullif(t.prefix, '~general') as class_id,
         case when t.prefix = '~general' then null else c.subject_code || ' · ' || c.title end as class_label,
         left(t.first_question, 200) as title,
         t.last_at
  from threads t
  left join public.classes c on t.prefix <> '~general' and c.id = t.prefix
  where t.first_question is not null
    and (
      t.prefix = '~general'
      or (c.id is not null and c.deleted_at is null and (
            c.instructor_id = (select auth.uid())
            or exists (select 1 from public.class_enrollments e
                       where e.class_id = c.id and e.student_id = (select auth.uid()) and e.left_at is null)))
    )
  order by t.last_at desc
  limit least(greatest(coalesce(p_limit, 100), 1), 200);
$$;

revoke execute on function public.my_ai_chat_sessions(int) from public, anon;
grant execute on function public.my_ai_chat_sessions(int) to authenticated;
