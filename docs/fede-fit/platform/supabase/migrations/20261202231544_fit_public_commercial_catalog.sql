begin;

-- A single provider owns the public catalog. This setting is private and
-- travels with a database export. A fresh installation starts unpublished.
create table fit_private.public_catalog_provider (
  singleton boolean primary key default true check (singleton),
  coach_id uuid not null references public.fit_coaches(user_id) on delete cascade
);
revoke all on fit_private.public_catalog_provider from public, anon, authenticated;

create function fit_private.public_commercial_plans() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(
    jsonb_build_object('offer_id', offer.id, 'name', offer.name, 'months', offer.months,
      'total', fit_private.offer_price(offer), 'services', offer.services)
    order by offer.months, offer.created_at, offer.id
  ), '[]'::jsonb)
  from fit_private.public_catalog_provider as provider
  join public.fit_staff as staff on staff.user_id = provider.coach_id
  join public.fit_commercial_offers as offer on offer.coach_id = provider.coach_id
  where staff.enabled and staff.archived_at is null
    and fit_private.offer_visible(offer)
$$;

-- Parse this reference when creating the wrapper. Callers need permission
-- on the helper alone, without namespace access to the private schema.
create function public.fit_public_commercial_plans() returns jsonb
language sql stable security invoker set search_path = ''
return fit_private.public_commercial_plans();

revoke all on function fit_private.public_commercial_plans(), public.fit_public_commercial_plans()
  from public, anon, authenticated;
grant execute on function fit_private.public_commercial_plans(), public.fit_public_commercial_plans()
  to anon, authenticated;

commit;
