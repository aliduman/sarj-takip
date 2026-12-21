-- Yerel geliştirme için örnek istasyon ve soketler.
-- Kullanıcı, check-in ve bayrak kayıtları auth.users gerektirdiği için burada yoktur.

set search_path = public, extensions;

insert into public.stations (
  station_no, name, network_brand, operator_name, address, service_type, is_green,
  lat, lng, has_ac, has_dc, ac_socket_count, dc_socket_count, max_power_kw, is_active
) values
  ('ŞRJ/8005', 'Kadıköy Sahil Şarj', 'Örnek Enerji', 'Örnek İşletmeci A.Ş.', 'Caferağa Mah. İstanbul', 'HALKA_ACIK', true, 40.9901, 29.0290, true, true, 1, 1, 180, true),
  ('ŞRJ/8006', 'Beşiktaş İskele DC', 'Boğaz Şarj', 'Boğaz İşletme', 'Sinanpaşa Mah. İstanbul', 'HALKA_ACIK', false, 41.0422, 29.0067, false, true, 0, 2, 120, true),
  ('ŞRJ/8100', 'Çankaya Ofis Özel', 'Anadolu Güç', 'Anadolu İşletme', 'Kızılay Ankara', 'OZEL', false, 39.9208, 32.8541, true, false, 1, 0, 11, true),
  ('ŞRJ/8200', 'İzmir Konak Hub', 'Örnek Enerji', 'Örnek İşletmeci A.Ş.', 'Konak İzmir', 'HALKA_ACIK', true, 38.4192, 27.1287, true, true, 1, 1, 60, true)
on conflict (station_no) do update set
  name = excluded.name,
  network_brand = excluded.network_brand,
  operator_name = excluded.operator_name,
  address = excluded.address,
  service_type = excluded.service_type,
  is_green = excluded.is_green,
  lat = excluded.lat,
  lng = excluded.lng,
  has_ac = excluded.has_ac,
  has_dc = excluded.has_dc,
  ac_socket_count = excluded.ac_socket_count,
  dc_socket_count = excluded.dc_socket_count,
  max_power_kw = excluded.max_power_kw,
  is_active = excluded.is_active,
  synced_at = now();

insert into public.station_sockets (socket_no, station_no, socket_type, connector_type, power_kw, is_active) values
  ('SKT/8005-1', 'ŞRJ/8005', 'AC', 'AC_TYPE2', 22, true),
  ('SKT/8005-2', 'ŞRJ/8005', 'DC', 'DC_CCS', 180, true),
  ('SKT/8006-1', 'ŞRJ/8006', 'DC', 'DC_CCS', 120, true),
  ('SKT/8006-2', 'ŞRJ/8006', 'DC', 'DC_CHADEMO', 50, true),
  ('SKT/8100-1', 'ŞRJ/8100', 'AC', 'AC_TYPE2', 11, true),
  ('SKT/8200-1', 'ŞRJ/8200', 'AC', 'AC_TYPE2', 22.5, true),
  ('SKT/8200-2', 'ŞRJ/8200', 'DC', 'DC_CCS', 60, true)
on conflict (socket_no) do update set
  station_no = excluded.station_no,
  socket_type = excluded.socket_type,
  connector_type = excluded.connector_type,
  power_kw = excluded.power_kw,
  is_active = excluded.is_active;
