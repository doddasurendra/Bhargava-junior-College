-- College IDs: never re-issue a number already in use (imports set IDs directly), and QA / test students
-- (name starting "QA ") get BJC-TEST-#### from their own counter, never the real BJC-<year>-… range.
create or replace function public.issue_college_id(p_lead uuid, p_actor uuid, p_template text, p_year int, p_codes jsonb, p_digits int)
returns text language plpgsql security definer set search_path to 'public' as $function$
declare
  v_student  students%rowtype;
  v_code     text;
  v_id       text;
  v_test     boolean;
  v_tries    int := 0;
begin
  if (select count(*) from admission_stage_events
       where lead_id = p_lead and stage in ('application', 'documents', 'fee', 'receipt', 'student_record')) < 5 then
    raise exception 'gate_not_met';
  end if;
  select * into v_student from students where lead_id = p_lead for update;
  if not found then raise exception 'no_student'; end if;
  if v_student.college_id is not null then raise exception 'already_issued'; end if;
  v_code := p_codes ->> v_student.program;
  if v_code is null then raise exception 'no_program_code'; end if;
  v_test := v_student.full_name ~* '^\s*qa\s' or v_student.is_test;

  loop
    v_tries := v_tries + 1;
    if v_tries > 1000 then raise exception 'no_free_college_id'; end if;
    if v_test then
      v_id := 'BJC-TEST-' || lpad(next_counter('college_id:TEST')::text, 4, '0');
    else
      v_id := replace(replace(replace(p_template, '{YEAR}', p_year::text), '{PROGRAM}', v_code), '{SEQ}',
                      lpad(next_counter('college_id:' || p_year || ':' || v_code)::text, p_digits, '0'));
    end if;
    exit when not exists (select 1 from students where college_id = v_id) and not exists (select 1 from leads where college_id = v_id);
  end loop;

  update students set college_id = v_id, is_test = is_test or v_test where id = v_student.id;
  update leads set college_id = v_id, status = 'admitted', next_follow_up_at = null where id = p_lead;
  insert into student_guardians (student_id, phone, name, relation, added_by)
  values (v_student.id, v_student.guardian_phone, v_student.guardian_name, 'guardian', p_actor)
  on conflict do nothing;
  perform sign_off_stage(p_lead, 'college_id', p_actor, v_id);
  insert into lead_audit (lead_id, actor_id, action, field, new_value) values (p_lead, p_actor, 'admitted', 'college_id', v_id);
  return v_id;
end $function$;
revoke all on function public.issue_college_id(uuid, uuid, text, int, jsonb, int) from public, anon, authenticated;
grant execute on function public.issue_college_id(uuid, uuid, text, int, jsonb, int) to service_role;

-- counters past the IDs already in use (the Excel import set BJC-2027-JEE-0001…0026 and NEET-0001…0024 directly)
insert into id_counters (key, value) values ('college_id:2027:JEE', 26), ('college_id:2027:NEET', 24)
on conflict (key) do update set value = greatest(id_counters.value, excluded.value);
