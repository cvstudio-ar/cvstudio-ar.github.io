create table cvstudio_brand_private.master_token_lifecycle (
  purpose text primary key check (purpose in ('d1','r2')),
  expires_on date,
  status text not null check (status in ('pending','active','rotation_required')),
  check (status='pending' or expires_on is not null)
);
create table cvstudio_brand_private.master_token_notices (
  purpose text not null references cvstudio_brand_private.master_token_lifecycle(purpose),
  expires_on date not null,
  milestone text not null check (milestone in ('30','14','7','expired','rotation_required')),
  primary key(purpose,expires_on,milestone)
);
alter table cvstudio_brand_private.master_token_lifecycle enable row level security;
alter table cvstudio_brand_private.master_token_notices enable row level security;
revoke all on cvstudio_brand_private.master_token_lifecycle,cvstudio_brand_private.master_token_notices
  from public,anon,authenticated,service_role;

insert into cvstudio_brand_private.master_token_lifecycle(purpose,expires_on,status) values
  ('d1','2027-03-10','rotation_required'),('r2',null,'pending');

create function cvstudio_brand_private.master_token_expiry_notices(day_local date) returns integer
language plpgsql set search_path=''
as $$
declare
  tracked record;
  remaining integer;
  milestone text;
  label text;
  heading text;
  detail text;
  category text;
  inserted integer := 0;
begin
  if day_local is null then raise invalid_parameter_value; end if;
  for tracked in
    select purpose,expires_on,status
    from cvstudio_brand_private.master_token_lifecycle where status in ('active','rotation_required')
  loop
    remaining:=tracked.expires_on-day_local;
    milestone:=case when tracked.status='rotation_required' then 'rotation_required'
      when remaining<=0 then 'expired' when remaining<=7 then '7'
      when remaining<=14 then '14' when remaining<=30 then '30' end;
    if milestone is null then continue; end if;
    insert into cvstudio_brand_private.master_token_notices values(tracked.purpose,tracked.expires_on,milestone)
      on conflict do nothing;
    if not found then continue; end if;
    label:=case when tracked.purpose='d1' then 'Cloudflare D1' else 'Cloudflare R2' end;
    heading:=case milestone
      when 'rotation_required' then 'Reemplazar token de aprovisionamiento · '
      when 'expired' then 'Token de aprovisionamiento vencido · '
      else 'Próximo vencimiento del token · ' end || label;
    detail:=case when milestone='rotation_required' then
      'Revocá el token anterior y cargá su reemplazo en GitHub Actions. Verificá el acceso y registrá la fecha del token nuevo.'
      when milestone='expired' then
      'Vencimiento: '||to_char(tracked.expires_on,'DD/MM/YYYY')||'. Renovalo y ejecutá la comprobación de provisión.'
      else 'Vencimiento: '||to_char(tracked.expires_on,'DD/MM/YYYY')||'. Quedan '||remaining||
        ' días. Prepará el reemplazo en GitHub Actions y verificá el acceso antes del vencimiento.' end;
    category:=case when milestone in ('expired','rotation_required','7') then 'Alto' else 'Medio' end;
    insert into public.cvstudio_brand_records(kind,data) values('alert',jsonb_build_object(
      'title',heading||' · '||tracked.expires_on||' · '||milestone,
      'heading',heading,'status','Pendiente','risk',category,'notes',detail,'source','CVStudio Master',
      'tokenPurpose',tracked.purpose,'tokenExpiry',tracked.expires_on,'expiryMilestone',milestone));
    inserted:=inserted+1;
  end loop;
  return inserted;
end
$$;
revoke all on function cvstudio_brand_private.master_token_expiry_notices(date) from public,anon,authenticated,service_role;

select cron.schedule('cvstudio-master-token-expiry','0 12 * * *',
  $notice$select cvstudio_brand_private.master_token_expiry_notices((now() at time zone 'America/Argentina/Buenos_Aires')::date);$notice$);
select cvstudio_brand_private.master_token_expiry_notices((now() at time zone 'America/Argentina/Buenos_Aires')::date);
