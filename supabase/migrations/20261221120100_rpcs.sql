-- Harita, istasyon detayı ve kişisel harcama RPC/View katmanı.
-- Topluluk fonksiyonları kullanıcı kimliği döndürmez.

set search_path = public, extensions;

create or replace function public.get_stations_in_bounds(
  min_lat double precision,
  min_lng double precision,
  max_lat double precision,
  max_lng double precision,
  p_service_type text default 'HALKA_ACIK',
  p_min_dc_sockets integer default null,
  p_verified_last_30d boolean default false,
  p_networks text[] default null,
  p_brand text default null,
  p_socket_type text default null,
  p_min_power_kw numeric default null,
  p_limit integer default 500
)
returns table (
  station_no text,
  name text,
  network_brand text,
  operator_name text,
  address text,
  service_type text,
  is_green boolean,
  lat double precision,
  lng double precision,
  has_ac boolean,
  has_dc boolean,
  ac_socket_count integer,
  dc_socket_count integer,
  max_power_kw numeric,
  success_count_30d bigint,
  issue_count_30d bigint,
  last_checkin_at timestamptz,
  flag_user_count bigint,
  has_location_warning boolean
)
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v_limit integer := greatest(1, least(coalesce(p_limit, 500), 2000));
  v_envelope geography;
begin
  v_envelope := st_makeenvelope(min_lng, min_lat, max_lng, max_lat, 4326)::geography;

  return query
  with bounds as (
    select s.*
    from public.stations s
    where s.is_active
      and s.location is not null
      and st_intersects(s.location, v_envelope)
      and (p_service_type is null or s.service_type = p_service_type)
      and (p_min_dc_sockets is null or s.dc_socket_count >= p_min_dc_sockets)
      and (p_networks is null or s.network_brand = any (p_networks))
      and (p_brand is null or s.network_brand = p_brand)
      and (
        p_socket_type is null
        or (p_socket_type = 'AC' and s.has_ac)
        or (p_socket_type = 'DC' and s.has_dc)
      )
      and (p_min_power_kw is null or s.max_power_kw >= p_min_power_kw)
  ),
  stats as (
    select
      c.station_no,
      count(*) filter (where c.status = 'success' and c.charged_at >= now() - interval '30 days') as success_count_30d,
      count(*) filter (where c.status = 'issue' and c.charged_at >= now() - interval '30 days') as issue_count_30d,
      max(c.charged_at) as last_checkin_at
    from public.charge_checkins c
    join bounds b on b.station_no = c.station_no
    group by c.station_no
  ),
  flags as (
    select
      f.station_no,
      count(distinct f.user_id) as flag_user_count
    from public.station_flags f
    join bounds b on b.station_no = f.station_no
    group by f.station_no
  )
  select
    b.station_no,
    b.name,
    b.network_brand,
    b.operator_name,
    b.address,
    b.service_type,
    b.is_green,
    b.lat,
    b.lng,
    b.has_ac,
    b.has_dc,
    b.ac_socket_count,
    b.dc_socket_count,
    b.max_power_kw,
    coalesce(st.success_count_30d, 0),
    coalesce(st.issue_count_30d, 0),
    st.last_checkin_at,
    coalesce(fl.flag_user_count, 0),
    coalesce(fl.flag_user_count, 0) >= 3
  from bounds b
  left join stats st on st.station_no = b.station_no
  left join flags fl on fl.station_no = b.station_no
  where (
    not coalesce(p_verified_last_30d, false)
    or coalesce(st.success_count_30d, 0) > 0
  )
  order by b.station_no
  limit v_limit;
end;
$$;

create or replace function public.get_station_brand_stats(
  p_station_no text,
  p_user_brand text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v_result jsonb;
begin
  with recent as (
    select *
    from public.charge_checkins c
    where c.station_no = p_station_no
      and c.charged_at >= now() - interval '30 days'
  ),
  by_brand as (
    select
      r.vehicle_brand,
      count(*) filter (where r.status = 'success') as success_count,
      count(*) filter (where r.status = 'issue') as issue_count,
      max(r.charged_at) filter (where r.status = 'success') as last_success_at,
      (
        select r2.vehicle_model
        from recent r2
        where r2.vehicle_brand = r.vehicle_brand
          and r2.status = 'success'
        order by r2.charged_at desc
        limit 1
      ) as last_success_model
    from recent r
    group by r.vehicle_brand
  ),
  totals as (
    select
      count(*) filter (where status = 'success') as total_success,
      count(*) filter (where status = 'issue') as total_issue,
      max(charged_at) filter (where status = 'success') as last_success_at,
      (
        select vehicle_model
        from recent
        where status = 'success'
        order by charged_at desc
        limit 1
      ) as last_success_model
    from recent
  ),
  weighted as (
    select
      coalesce(sum(case when p_user_brand is not null and vehicle_brand = p_user_brand then 2 else 1 end)
        filter (where status = 'success'), 0) as weighted_success,
      coalesce(sum(case when p_user_brand is not null and vehicle_brand = p_user_brand then 2 else 1 end), 0) as weighted_total
    from recent
  )
  select jsonb_build_object(
    'window_days', 30,
    'user_brand', p_user_brand,
    'brands', coalesce((
      select jsonb_agg(jsonb_build_object(
        'vehicle_brand', b.vehicle_brand,
        'success_count', b.success_count,
        'issue_count', b.issue_count,
        'last_success_at', b.last_success_at,
        'last_success_model', b.last_success_model
      ) order by b.vehicle_brand)
      from by_brand b
    ), '[]'::jsonb),
    'total_success', t.total_success,
    'total_issue', t.total_issue,
    'weighted_trust_score', case
      when w.weighted_total = 0 then null
      else round(w.weighted_success::numeric / w.weighted_total::numeric, 4)
    end,
    'last_success_at', t.last_success_at,
    'last_success_model', t.last_success_model
  )
  into v_result
  from totals t, weighted w;

  return v_result;
end;
$$;

create or replace function public.get_station_detail(
  p_station_no text,
  p_user_brand text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v_station jsonb;
  v_flag_user_count bigint;
begin
  select jsonb_build_object(
    'station_no', s.station_no,
    'name', s.name,
    'network_brand', s.network_brand,
    'operator_name', s.operator_name,
    'address', s.address,
    'service_type', s.service_type,
    'is_green', s.is_green,
    'lat', s.lat,
    'lng', s.lng,
    'has_ac', s.has_ac,
    'has_dc', s.has_dc,
    'ac_socket_count', s.ac_socket_count,
    'dc_socket_count', s.dc_socket_count,
    'max_power_kw', s.max_power_kw,
    'is_active', s.is_active,
    'synced_at', s.synced_at
  )
  into v_station
  from public.stations s
  where s.station_no = p_station_no;

  if v_station is null then
    return null;
  end if;

  select count(distinct f.user_id)
  into v_flag_user_count
  from public.station_flags f
  where f.station_no = p_station_no
    and f.reason in ('wrong_location', 'inaccessible');

  return jsonb_build_object(
    'station', v_station,
    'sockets', coalesce((
      select jsonb_agg(jsonb_build_object(
        'socket_no', sk.socket_no,
        'socket_type', sk.socket_type,
        'connector_type', sk.connector_type,
        'power_kw', sk.power_kw
      ) order by sk.socket_no)
      from public.station_sockets sk
      where sk.station_no = p_station_no
        and sk.is_active
    ), '[]'::jsonb),
    'brand_trust', public.get_station_brand_stats(p_station_no, p_user_brand),
    'recent_checkins', coalesce((
      select jsonb_agg(item order by charged_at desc)
      from (
        select jsonb_build_object(
          'status', c.status,
          'vehicle_brand', c.vehicle_brand,
          'vehicle_model', c.vehicle_model,
          'socket_type', c.socket_type,
          'speed_rating', c.speed_rating,
          'issue_tags', to_jsonb(c.issue_tags),
          'charged_at', c.charged_at
        ) as item,
        c.charged_at
        from public.charge_checkins c
        where c.station_no = p_station_no
        order by c.charged_at desc
        limit 3
      ) recent
    ), '[]'::jsonb),
    'issue_chips_7d', coalesce((
      select jsonb_agg(jsonb_build_object('tag', tag, 'count', tag_count) order by tag_count desc, tag)
      from (
        select tag, count(*) as tag_count
        from public.charge_checkins c
        cross join lateral unnest(c.issue_tags) as tag
        where c.station_no = p_station_no
          and c.charged_at >= now() - interval '7 days'
        group by tag
      ) chips
    ), '[]'::jsonb),
    'model_breakdown', coalesce((
      select jsonb_agg(jsonb_build_object(
        'vehicle_brand', m.vehicle_brand,
        'vehicle_model', m.vehicle_model,
        'success_count', m.success_count,
        'issue_count', m.issue_count,
        'last_charged_at', m.last_charged_at
      ) order by m.vehicle_brand, m.vehicle_model)
      from (
        select
          c.vehicle_brand,
          c.vehicle_model,
          count(*) filter (where c.status = 'success') as success_count,
          count(*) filter (where c.status = 'issue') as issue_count,
          max(c.charged_at) as last_charged_at
        from public.charge_checkins c
        where c.station_no = p_station_no
        group by c.vehicle_brand, c.vehicle_model
      ) m
    ), '[]'::jsonb),
    'flags', jsonb_build_object(
      'flag_user_count', coalesce(v_flag_user_count, 0),
      'has_location_warning', coalesce(v_flag_user_count, 0) >= 3
    ),
    'price_signal', jsonb_build_object(
      'ac', (
        select jsonb_build_object(
          'avg_unit_price_try', round(avg(c.unit_price_try), 4),
          'sample_count', count(*),
          'last_reported_at', max(c.charged_at)
        )
        from public.charge_checkins c
        where c.station_no = p_station_no
          and c.socket_type = 'AC'
          and c.unit_price_try is not null
          and c.charged_at >= now() - interval '30 days'
      ),
      'dc', (
        select jsonb_build_object(
          'avg_unit_price_try', round(avg(c.unit_price_try), 4),
          'sample_count', count(*),
          'last_reported_at', max(c.charged_at)
        )
        from public.charge_checkins c
        where c.station_no = p_station_no
          and c.socket_type = 'DC'
          and c.unit_price_try is not null
          and c.charged_at >= now() - interval '30 days'
      )
    )
  );
end;
$$;

create or replace view public.my_vehicle_spending_summary
with (security_invoker = true)
as
select
  v.id as vehicle_id,
  v.brand,
  v.model,
  v.nickname,
  v.is_default,
  coalesce(sum(c.energy_kwh), 0) as total_energy_kwh,
  coalesce(sum(c.total_cost_try), 0) as total_cost_try,
  case
    when coalesce(sum(c.energy_kwh), 0) > 0 and coalesce(sum(c.total_cost_try), 0) > 0
      then round(sum(c.total_cost_try) / sum(c.energy_kwh), 4)
    else round(avg(c.unit_price_try), 4)
  end as avg_unit_price_try,
  count(c.id) as checkin_count
from public.user_vehicles v
left join public.charge_checkins c
  on c.vehicle_id = v.id
 and c.user_id = v.user_id
where v.user_id = (select auth.uid())
group by v.id, v.brand, v.model, v.nickname, v.is_default;

create or replace function public.get_my_vehicle_spending_summary()
returns table (
  vehicle_id uuid,
  brand text,
  model text,
  nickname text,
  is_default boolean,
  total_energy_kwh numeric,
  total_cost_try numeric,
  avg_unit_price_try numeric,
  checkin_count bigint
)
language sql
stable
security invoker
set search_path = public
as $$
  select
    s.vehicle_id,
    s.brand,
    s.model,
    s.nickname,
    s.is_default,
    s.total_energy_kwh,
    s.total_cost_try,
    s.avg_unit_price_try,
    s.checkin_count
  from public.my_vehicle_spending_summary s
  where (select auth.uid()) is not null;
$$;

create or replace function public.get_my_station_spending_history(
  p_vehicle_id uuid default null
)
returns table (
  station_no text,
  station_name text,
  network_brand text,
  total_energy_kwh numeric,
  total_cost_try numeric,
  avg_unit_price_try numeric,
  checkin_count bigint,
  last_charged_at timestamptz
)
language sql
stable
security invoker
set search_path = public
as $$
  select
    c.station_no,
    s.name as station_name,
    s.network_brand,
    coalesce(sum(c.energy_kwh), 0) as total_energy_kwh,
    coalesce(sum(c.total_cost_try), 0) as total_cost_try,
    case
      when coalesce(sum(c.energy_kwh), 0) > 0 and coalesce(sum(c.total_cost_try), 0) > 0
        then round(sum(c.total_cost_try) / sum(c.energy_kwh), 4)
      else round(avg(c.unit_price_try), 4)
    end as avg_unit_price_try,
    count(*) as checkin_count,
    max(c.charged_at) as last_charged_at
  from public.charge_checkins c
  join public.stations s on s.station_no = c.station_no
  where c.user_id = (select auth.uid())
    and (p_vehicle_id is null or c.vehicle_id = p_vehicle_id)
  group by c.station_no, s.name, s.network_brand
  order by max(c.charged_at) desc;
$$;

revoke all on function public.get_stations_in_bounds(double precision, double precision, double precision, double precision, text, integer, boolean, text[], text, text, numeric, integer) from public;
revoke all on function public.get_station_detail(text, text) from public;
revoke all on function public.get_station_brand_stats(text, text) from public;
revoke all on function public.get_my_vehicle_spending_summary() from public;
revoke all on function public.get_my_station_spending_history(uuid) from public;

grant execute on function public.get_stations_in_bounds(double precision, double precision, double precision, double precision, text, integer, boolean, text[], text, text, numeric, integer) to anon, authenticated;
grant execute on function public.get_station_detail(text, text) to anon, authenticated;
grant execute on function public.get_station_brand_stats(text, text) to anon, authenticated;
grant execute on function public.get_my_vehicle_spending_summary() to authenticated;
grant execute on function public.get_my_station_spending_history(uuid) to authenticated;

grant select on public.my_vehicle_spending_summary to authenticated;
