-- Run only against a disposable local database after the card-order migration.
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001', false);
select public.interview_reorder_cards(null, array['10000000-0000-0000-0000-000000000002'::uuid,'10000000-0000-0000-0000-000000000001'::uuid]);
select public.interview_reorder_cards('10000000-0000-0000-0000-000000000001', array['20000000-0000-0000-0000-000000000002'::uuid,'20000000-0000-0000-0000-000000000001'::uuid]);
update public.preparations set color = '#123456' where id = '10000000-0000-0000-0000-000000000001';
update public.responses set color = '#123456' where id = '20000000-0000-0000-0000-000000000001';
do $$ begin
  if (select sort_order from public.preparations where id = '10000000-0000-0000-0000-000000000002') <> 0 or
     (select sort_order from public.responses where id = '20000000-0000-0000-0000-000000000002') <> 0 then
    raise exception 'Order not saved';
  end if;
  begin
    perform public.interview_reorder_cards(null, array['10000000-0000-0000-0000-000000000003'::uuid]);
    raise exception 'Foreign ID accepted';
  exception when invalid_parameter_value then null; end;
  begin
    perform public.interview_reorder_cards(null, array['10000000-0000-0000-0000-000000000001'::uuid,'10000000-0000-0000-0000-000000000001'::uuid]);
    raise exception 'Duplicate ID accepted';
  exception when invalid_parameter_value then null; end;
  begin
    perform public.interview_reorder_cards('10000000-0000-0000-0000-000000000003', array[]::uuid[]);
    raise exception 'Foreign preparation accepted';
  exception when invalid_parameter_value then null; end;
end $$;
reset role;
do $$ begin
  if (select sort_order from public.preparations where id = '10000000-0000-0000-0000-000000000003') is not null then raise exception 'Foreign record modified'; end if;
end $$;
