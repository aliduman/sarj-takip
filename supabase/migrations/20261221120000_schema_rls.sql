-- EPDK + kullanıcı şarj verisi: tablolar, PostGIS, RLS, indeksler ve tetikleyiciler.

create schema if not exists extensions;
create extension if not exists postgis with schema extensions;
create extension if not exists pgcrypto with schema extensions;

set search_path = public, extensions;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table if not exists public.stations (
  station_no text primary key,
  name text not null,
  network_brand text,
  operator_name text,
  address text,
  service_type text,
  is_green boolean not null default false,
  lat double precision not null,
  lng double precision not null,
  location geography(point, 4326),
  has_ac boolean not null default false,
  has_dc boolean not null default false,
  ac_socket_count integer not null default 0,
  dc_socket_count integer not null default 0,
  max_power_kw numeric,
  is_active boolean not null default true,
  synced_at timestamptz not null default now(),
  constraint stations_lat_range check (lat >= -90 and lat <= 90),
  constraint stations_lng_range check (lng >= -180 and lng <= 180),
  constraint stations_socket_counts_nonnegative check (ac_socket_count >= 0 and dc_socket_count >= 0)
);

create or replace function public.set_station_location()
returns trigger
language plpgsql
set search_path = public, extensions
as $$
begin
  new.location := st_setsrid(st_makepoint(new.lng, new.lat), 4326)::geography;
  return new;
end;
$$;

drop trigger if exists stations_set_location on public.stations;
create trigger stations_set_location
before insert or update of lat, lng
on public.stations
for each row
execute function public.set_station_location();

create table if not exists public.station_sockets (
  socket_no text primary key,
  station_no text not null references public.stations(station_no) on delete cascade,
  socket_type text,
  connector_type text,
  power_kw numeric,
  is_active boolean not null default true
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  default_vehicle_brand text,
  default_vehicle_model text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
before update on public.profiles
for each row
execute function public.set_updated_at();

create table if not exists public.user_vehicles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  brand text not null,
  model text,
  nickname text,
  battery_kwh numeric,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint user_vehicles_battery_positive check (battery_kwh is null or battery_kwh > 0)
);

drop trigger if exists user_vehicles_set_updated_at on public.user_vehicles;
create trigger user_vehicles_set_updated_at
before update on public.user_vehicles
for each row
execute function public.set_updated_at();

create unique index if not exists user_vehicles_one_default
  on public.user_vehicles (user_id)
  where is_default;

create table if not exists public.charge_checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  station_no text not null references public.stations(station_no) on delete cascade,
  vehicle_id uuid references public.user_vehicles(id) on delete set null,
  vehicle_brand text not null,
  vehicle_model text,
  socket_type text,
  connector_type text,
  status text not null,
  issue_tags text[] not null default '{}',
  speed_rating text,
  energy_kwh numeric,
  total_cost_try numeric,
  unit_price_try numeric,
  note text,
  charged_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint charge_checkins_socket_type_chk check (socket_type is null or socket_type in ('AC', 'DC')),
  constraint charge_checkins_status_chk check (status in ('success', 'issue')),
  constraint charge_checkins_speed_rating_chk check (speed_rating is null or speed_rating in ('expected', 'slow')),
  constraint charge_checkins_energy_positive check (energy_kwh is null or energy_kwh > 0),
  constraint charge_checkins_cost_nonnegative check (total_cost_try is null or total_cost_try >= 0),
  constraint charge_checkins_unit_price_nonnegative check (unit_price_try is null or unit_price_try >= 0)
);

create or replace function public.prepare_charge_checkin()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.unit_price_try is null
     and new.total_cost_try is not null
     and new.energy_kwh is not null
     and new.energy_kwh > 0 then
    new.unit_price_try := round(new.total_cost_try / new.energy_kwh, 4);
  end if;

  if new.socket_type is null and new.connector_type is not null then
    if new.connector_type like 'AC%' then
      new.socket_type := 'AC';
    elsif new.connector_type like 'DC%' then
      new.socket_type := 'DC';
    end if;
  end if;

  if new.vehicle_id is not null then
    if not exists (
      select 1
      from public.user_vehicles v
      where v.id = new.vehicle_id
        and v.user_id = new.user_id
    ) then
      raise exception 'vehicle_id bu kullanıcıya ait değil';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists charge_checkins_prepare on public.charge_checkins;
create trigger charge_checkins_prepare
before insert or update
on public.charge_checkins
for each row
execute function public.prepare_charge_checkin();

create table if not exists public.station_flags (
  id uuid primary key default gen_random_uuid(),
  station_no text not null references public.stations(station_no) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  reason text not null default 'wrong_location',
  note text,
  created_at timestamptz not null default now(),
  constraint station_flags_reason_chk check (reason in ('wrong_location', 'inaccessible', 'closed', 'other')),
  constraint station_flags_unique_user_reason unique (station_no, user_id, reason)
);

create index if not exists stations_location_gix on public.stations using gist (location);
create index if not exists stations_service_type_idx on public.stations (service_type);
create index if not exists stations_is_active_idx on public.stations (is_active);
create index if not exists stations_network_brand_idx on public.stations (network_brand);
create index if not exists stations_dc_socket_count_idx on public.stations (dc_socket_count);
create index if not exists stations_max_power_kw_idx on public.stations (max_power_kw);
create index if not exists station_sockets_station_no_idx on public.station_sockets (station_no);
create index if not exists user_vehicles_user_id_idx on public.user_vehicles (user_id);
create index if not exists charge_checkins_station_charged_idx on public.charge_checkins (station_no, charged_at desc);
create index if not exists charge_checkins_user_vehicle_idx on public.charge_checkins (user_id, vehicle_id);
create index if not exists charge_checkins_user_id_idx on public.charge_checkins (user_id);
create index if not exists station_flags_station_user_idx on public.station_flags (station_no, user_id);

alter table public.stations enable row level security;
alter table public.station_sockets enable row level security;
alter table public.profiles enable row level security;
alter table public.user_vehicles enable row level security;
alter table public.charge_checkins enable row level security;
alter table public.station_flags enable row level security;

revoke all on table public.stations from anon, authenticated, public;
revoke all on table public.station_sockets from anon, authenticated, public;
revoke all on table public.profiles from anon, authenticated, public;
revoke all on table public.user_vehicles from anon, authenticated, public;
revoke all on table public.charge_checkins from anon, authenticated, public;
revoke all on table public.station_flags from anon, authenticated, public;

grant select on table public.stations to anon, authenticated;
grant select on table public.station_sockets to anon, authenticated;
grant select, insert, update, delete on table public.stations to service_role;
grant select, insert, update, delete on table public.station_sockets to service_role;

grant select, insert, update on table public.profiles to authenticated;
grant select, insert, update, delete on table public.profiles to service_role;

grant select, insert, update, delete on table public.user_vehicles to authenticated;
grant select, insert, update, delete on table public.user_vehicles to service_role;

grant select, insert, update, delete on table public.charge_checkins to authenticated;
grant select, insert, update, delete on table public.charge_checkins to service_role;

grant select, insert, delete on table public.station_flags to authenticated;
grant select, insert, update, delete on table public.station_flags to service_role;

drop policy if exists stations_public_read on public.stations;
create policy stations_public_read
  on public.stations
  for select
  to anon, authenticated
  using (true);

drop policy if exists station_sockets_public_read on public.station_sockets;
create policy station_sockets_public_read
  on public.station_sockets
  for select
  to anon, authenticated
  using (true);

drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own
  on public.profiles
  for select
  to authenticated
  using ((select auth.uid()) = id);

drop policy if exists profiles_insert_own on public.profiles;
create policy profiles_insert_own
  on public.profiles
  for insert
  to authenticated
  with check ((select auth.uid()) = id);

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own
  on public.profiles
  for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

drop policy if exists user_vehicles_select_own on public.user_vehicles;
create policy user_vehicles_select_own
  on public.user_vehicles
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists user_vehicles_insert_own on public.user_vehicles;
create policy user_vehicles_insert_own
  on public.user_vehicles
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists user_vehicles_update_own on public.user_vehicles;
create policy user_vehicles_update_own
  on public.user_vehicles
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists user_vehicles_delete_own on public.user_vehicles;
create policy user_vehicles_delete_own
  on public.user_vehicles
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists charge_checkins_select_own on public.charge_checkins;
create policy charge_checkins_select_own
  on public.charge_checkins
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists charge_checkins_insert_own on public.charge_checkins;
create policy charge_checkins_insert_own
  on public.charge_checkins
  for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and (
      vehicle_id is null or exists (
        select 1
        from public.user_vehicles v
        where v.id = vehicle_id
          and v.user_id = (select auth.uid())
      )
    )
  );

drop policy if exists charge_checkins_update_own on public.charge_checkins;
create policy charge_checkins_update_own
  on public.charge_checkins
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (
      vehicle_id is null or exists (
        select 1
        from public.user_vehicles v
        where v.id = vehicle_id
          and v.user_id = (select auth.uid())
      )
    )
  );

drop policy if exists charge_checkins_delete_own on public.charge_checkins;
create policy charge_checkins_delete_own
  on public.charge_checkins
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists station_flags_select_own on public.station_flags;
create policy station_flags_select_own
  on public.station_flags
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists station_flags_insert_own on public.station_flags;
create policy station_flags_insert_own
  on public.station_flags
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists station_flags_delete_own on public.station_flags;
create policy station_flags_delete_own
  on public.station_flags
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id)
  values (new.id)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row
execute function public.handle_new_user();
