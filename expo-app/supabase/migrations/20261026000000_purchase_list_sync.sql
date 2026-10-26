create table if not exists public.purchase_households (
  id uuid primary key default gen_random_uuid(),
  share_code text not null unique check (share_code ~ '^[A-Z0-9]{10}$'),
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.purchase_household_members (
  household_id uuid not null references public.purchase_households(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (household_id, user_id)
);

create table if not exists public.purchase_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.purchase_households(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 160),
  halal_only boolean not null default false,
  completed boolean not null default false,
  best_price text,
  best_store text,
  price_checked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.prayer_tracking (
  household_id uuid not null references public.purchase_households(id) on delete cascade,
  prayer_date date not null,
  statuses jsonb not null default '{}'::jsonb check (jsonb_typeof(statuses) = 'object'),
  updated_at timestamptz not null default now(),
  primary key (household_id, prayer_date)
);

create index if not exists purchase_household_members_user_idx
  on public.purchase_household_members(user_id);
create index if not exists purchase_items_household_created_idx
  on public.purchase_items(household_id, created_at desc);

alter table public.purchase_households enable row level security;
alter table public.purchase_household_members enable row level security;
alter table public.purchase_items enable row level security;
alter table public.prayer_tracking enable row level security;

create or replace function public.is_mriyas_user()
returns boolean
language sql
stable
set search_path = ''
as $$
  select lower(coalesce(auth.jwt() ->> 'email', '')) ~ '^[^@[:space:]]+@mriyas[.]com$';
$$;

create or replace function public.is_purchase_household_member(target_household_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.purchase_household_members membership
    where membership.household_id = target_household_id
      and membership.user_id = auth.uid()
  );
$$;

create or replace function public.create_purchase_household()
returns table(household_id uuid, family_code text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  new_household_id uuid;
  new_family_code text;
begin
  if current_user_id is null or not public.is_mriyas_user() then
    raise exception 'A verified @mriyas.com account is required';
  end if;

  loop
    new_family_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
    exit when not exists (
      select 1 from public.purchase_households where share_code = new_family_code
    );
  end loop;

  insert into public.purchase_households (share_code, created_by)
  values (new_family_code, current_user_id)
  returning id into new_household_id;

  insert into public.purchase_household_members (household_id, user_id)
  values (new_household_id, current_user_id);

  return query select new_household_id, new_family_code;
end;
$$;

create or replace function public.join_purchase_household(input_family_code text)
returns table(household_id uuid, family_code text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  matched_household_id uuid;
  normalized_code text := upper(regexp_replace(input_family_code, '[^A-Za-z0-9]', '', 'g'));
begin
  if current_user_id is null or not public.is_mriyas_user() then
    raise exception 'A verified @mriyas.com account is required';
  end if;

  select household.id into matched_household_id
  from public.purchase_households household
  where household.share_code = normalized_code;

  if matched_household_id is null then
    raise exception 'Family code not found';
  end if;

  insert into public.purchase_household_members (household_id, user_id)
  values (matched_household_id, current_user_id)
  on conflict do nothing;

  return query select matched_household_id, normalized_code;
end;
$$;

create or replace function public.touch_purchase_item_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists purchase_items_touch_updated_at on public.purchase_items;
create trigger purchase_items_touch_updated_at
before update on public.purchase_items
for each row execute function public.touch_purchase_item_updated_at();

drop trigger if exists prayer_tracking_touch_updated_at on public.prayer_tracking;
create trigger prayer_tracking_touch_updated_at
before update on public.prayer_tracking
for each row execute function public.touch_purchase_item_updated_at();

drop policy if exists "Members can view purchase households" on public.purchase_households;
create policy "Members can view purchase households"
on public.purchase_households for select to authenticated
using (public.is_mriyas_user() and public.is_purchase_household_member(id));

drop policy if exists "Members can view their membership" on public.purchase_household_members;
create policy "Members can view their membership"
on public.purchase_household_members for select to authenticated
using (public.is_mriyas_user() and user_id = auth.uid());

drop policy if exists "Members can view purchase items" on public.purchase_items;
create policy "Members can view purchase items"
on public.purchase_items for select to authenticated
using (public.is_mriyas_user() and public.is_purchase_household_member(household_id));

drop policy if exists "Members can add purchase items" on public.purchase_items;
create policy "Members can add purchase items"
on public.purchase_items for insert to authenticated
with check (public.is_mriyas_user() and public.is_purchase_household_member(household_id));

drop policy if exists "Members can update purchase items" on public.purchase_items;
create policy "Members can update purchase items"
on public.purchase_items for update to authenticated
using (public.is_mriyas_user() and public.is_purchase_household_member(household_id))
with check (public.is_mriyas_user() and public.is_purchase_household_member(household_id));

drop policy if exists "Members can delete purchase items" on public.purchase_items;
create policy "Members can delete purchase items"
on public.purchase_items for delete to authenticated
using (public.is_mriyas_user() and public.is_purchase_household_member(household_id));

drop policy if exists "Members can view prayer tracking" on public.prayer_tracking;
create policy "Members can view prayer tracking"
on public.prayer_tracking for select to authenticated
using (public.is_mriyas_user() and public.is_purchase_household_member(household_id));

drop policy if exists "Members can add prayer tracking" on public.prayer_tracking;
create policy "Members can add prayer tracking"
on public.prayer_tracking for insert to authenticated
with check (public.is_mriyas_user() and public.is_purchase_household_member(household_id));

drop policy if exists "Members can update prayer tracking" on public.prayer_tracking;
create policy "Members can update prayer tracking"
on public.prayer_tracking for update to authenticated
using (public.is_mriyas_user() and public.is_purchase_household_member(household_id))
with check (public.is_mriyas_user() and public.is_purchase_household_member(household_id));

drop policy if exists "Members can delete prayer tracking" on public.prayer_tracking;
create policy "Members can delete prayer tracking"
on public.prayer_tracking for delete to authenticated
using (public.is_mriyas_user() and public.is_purchase_household_member(household_id));

revoke all on public.purchase_households from anon, authenticated;
revoke all on public.purchase_household_members from anon, authenticated;
revoke all on public.purchase_items from anon, authenticated;
revoke all on public.prayer_tracking from anon, authenticated;
grant select on public.purchase_households to authenticated;
grant select on public.purchase_household_members to authenticated;
grant select, insert, update, delete on public.purchase_items to authenticated;
grant select, insert, update, delete on public.prayer_tracking to authenticated;

revoke all on function public.is_purchase_household_member(uuid) from public, anon;
revoke all on function public.is_mriyas_user() from public, anon;
revoke all on function public.create_purchase_household() from public, anon;
revoke all on function public.join_purchase_household(text) from public, anon;
grant execute on function public.is_purchase_household_member(uuid) to authenticated;
grant execute on function public.is_mriyas_user() to authenticated;
grant execute on function public.create_purchase_household() to authenticated;
grant execute on function public.join_purchase_household(text) to authenticated;

alter table public.purchase_items replica identity full;
alter table public.prayer_tracking replica identity full;
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'purchase_items'
  ) then
    alter publication supabase_realtime add table public.purchase_items;
  end if;
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'prayer_tracking'
  ) then
    alter publication supabase_realtime add table public.prayer_tracking;
  end if;
end;
$$;
