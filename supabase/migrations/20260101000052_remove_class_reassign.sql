-- 052 classes are never moved to another instructor (as in Google Classroom): a class stays with the
-- teacher who created it. Drops the reassign function from 026 and the advice to use it.

drop function if exists public.admin_reassign_classes(uuid, uuid);

create or replace function public.admin_delete_users(p_ids uuid[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_ids uuid[]; v_names text; v_n int; v_blocked text;
begin
  perform private.assert_admin();
  select coalesce(array_agg(id), '{}'), string_agg(full_name, ', ') into v_ids, v_names
  from public.users where id = any(p_ids) and role in ('student', 'instructor');
  if coalesce(array_length(v_ids, 1), 0) = 0 then return jsonb_build_object('deleted', 0); end if;

  select string_agg(distinct u.full_name, ', ') into v_blocked
  from public.users u join public.classes c on c.instructor_id = u.id where u.id = any(v_ids);
  if v_blocked is not null then
    raise exception '% still own(s) classes. Deactivate the account instead.', left(v_blocked, 120)
      using errcode = '22023';
  end if;

  delete from auth.users where id = any(v_ids);
  get diagnostics v_n = row_count;
  perform private.audit('delete', 'Permanently deleted ' || v_n || ' user account' || case when v_n = 1 then '' else 's' end
    || ': ' || left(v_names, 160) || '.', 'user', to_jsonb(v_ids));
  return jsonb_build_object('deleted', v_n);
end $$;
