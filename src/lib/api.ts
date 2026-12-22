import { assertOwnCheckinId } from './checkin-mutate.mjs';
import { createDemoStore } from './demo-store.mjs';
import { searchStationsByQuery } from './filters.mjs';
import { isLiveMode, supabase } from './supabase';
import type { Checkin, SpendingSummary, Station, StationSocket, Vehicle } from './types';

const demo = createDemoStore();
const SOCKET_KEY = 'sarj-takip-vehicle-sockets';

function readSockets(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(SOCKET_KEY) || '{}') as Record<string, string>;
  } catch {
    return {};
  }
}

function writeSocket(id: string, sockets: string) {
  const all = readSockets();
  all[id] = sockets;
  localStorage.setItem(SOCKET_KEY, JSON.stringify(all));
}

function mapSocket(row: Record<string, unknown>): StationSocket {
  return {
    socketNo: String(row.socket_no ?? row.socketNo ?? ''),
    socketType: String(row.socket_type ?? row.socketType ?? ''),
    connectorType: String(row.connector_type ?? row.connectorType ?? ''),
    powerKw: row.power_kw == null && row.powerKw == null ? null : Number(row.power_kw ?? row.powerKw),
  };
}

function mapStation(row: Record<string, unknown>): Station {
  const sockets = Array.isArray(row.sockets) ? (row.sockets as Record<string, unknown>[]).map(mapSocket) : undefined;
  return {
    stationNo: String(row.station_no ?? row.stationNo),
    name: String(row.name ?? ''),
    networkBrand: String(row.network_brand ?? row.networkBrand ?? ''),
    address: String(row.address ?? ''),
    lat: Number(row.lat),
    lng: Number(row.lng),
    hasAc: Boolean(row.has_ac ?? row.hasAc),
    hasDc: Boolean(row.has_dc ?? row.hasDc),
    acSocketCount: Number(row.ac_socket_count ?? row.acSocketCount ?? 0),
    dcSocketCount: Number(row.dc_socket_count ?? row.dcSocketCount ?? 0),
    maxPowerKw: row.max_power_kw == null && row.maxPowerKw == null ? null : Number(row.max_power_kw ?? row.maxPowerKw),
    sockets,
    serviceType: String(row.service_type ?? row.serviceType ?? ''),
  };
}

function mapConnector(value: unknown, socketType?: unknown) {
  const raw = String(value || socketType || '').toUpperCase();
  if (raw.includes('TYPE2') || raw === 'AC') return 'AC_TYPE2';
  if (raw.includes('CHADEMO')) return 'DC_CHADEMO';
  return 'DC_CCS';
}

async function ensureSession() {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  if (data.session) return data.session;
  const anon = await supabase.auth.signInAnonymously();
  if (anon.data.session) return anon.data.session;
  return null;
}

export function usingDemo() {
  return !isLiveMode;
}

export async function listStationsInBounds(bounds: {
  minLat: number;
  minLng: number;
  maxLat: number;
  maxLng: number;
}): Promise<Station[]> {
  if (!supabase) return demo.listStations() as Station[];
  const { data, error } = await supabase.rpc('get_stations_in_bounds', {
    min_lat: bounds.minLat,
    min_lng: bounds.minLng,
    max_lat: bounds.maxLat,
    max_lng: bounds.maxLng,
    p_service_type: 'HALKA_ACIK',
    p_limit: 500,
  });
  if (error) throw error;
  return ((data as Record<string, unknown>[]) || []).map(mapStation);
}

export async function searchStations(query: string): Promise<Station[]> {
  if (!supabase) return demo.searchStations(query) as Station[];
  const q = query.trim();
  let request = supabase
    .from('stations')
    .select('station_no,name,network_brand,address,lat,lng,has_ac,has_dc,ac_socket_count,dc_socket_count,max_power_kw,service_type')
    .eq('is_active', true)
    .limit(200);
  if (q) {
    request = request.or(`name.ilike.%${q}%,network_brand.ilike.%${q}%,address.ilike.%${q}%`);
  }
  const { data, error } = await request;
  if (error) throw error;
  return searchStationsByQuery(((data as Record<string, unknown>[]) || []).map(mapStation), q) as Station[];
}

export async function getStationDetail(stationNo: string): Promise<{ station: Station; checkins: Checkin[] } | null> {
  if (!supabase) {
    const detail = demo.getStationDetail(stationNo);
    return detail as { station: Station; checkins: Checkin[] } | null;
  }

  const { data, error } = await supabase.rpc('get_station_detail', {
    p_station_no: stationNo,
  });
  if (error) throw error;
  if (!data) return null;
  const payload = data as {
    station: Record<string, unknown>;
    sockets?: Array<Record<string, unknown>>;
    recent_checkins?: Array<Record<string, unknown>>;
  };
  await supabase.rpc('get_station_brand_stats', { p_station_no: stationNo });

  const recent = (payload.recent_checkins || []).map((row, index) => ({
    id: `rpc-${stationNo}-${index}`,
    stationNo,
    vehicleBrand: String(row.vehicle_brand || ''),
    vehicleModel: String(row.vehicle_model || ''),
    connectorType: mapConnector(row.connector_type, row.socket_type),
    energyKwh: row.energy_kwh == null ? null : Number(row.energy_kwh),
    totalCostTry: row.total_cost_try == null ? null : Number(row.total_cost_try),
    status: row.status === 'issue' ? 'issue' : 'success',
    note: String(row.note || ''),
    issueTags: Array.isArray(row.issue_tags) ? (row.issue_tags as string[]) : [],
    chargedAt: String(row.charged_at || new Date().toISOString()),
  })) as Checkin[];

  const session = await ensureSession();
  let own: Checkin[] = [];
  if (session) {
    const ownRes = await supabase
      .from('charge_checkins')
      .select('id,station_no,vehicle_id,vehicle_brand,vehicle_model,connector_type,socket_type,energy_kwh,total_cost_try,status,issue_tags,note,charged_at')
      .eq('station_no', stationNo)
      .order('charged_at', { ascending: false });
    own = ((ownRes.data as Record<string, unknown>[]) || []).map((row) => ({
      id: String(row.id),
      stationNo,
      vehicleId: row.vehicle_id ? String(row.vehicle_id) : null,
      vehicleBrand: String(row.vehicle_brand || ''),
      vehicleModel: String(row.vehicle_model || ''),
      connectorType: mapConnector(row.connector_type, row.socket_type),
      energyKwh: row.energy_kwh == null ? null : Number(row.energy_kwh),
      totalCostTry: row.total_cost_try == null ? null : Number(row.total_cost_try),
      status: row.status === 'issue' ? 'issue' : 'success',
      note: String(row.note || ''),
      issueTags: Array.isArray(row.issue_tags) ? (row.issue_tags as string[]) : [],
      chargedAt: String(row.charged_at),
      mine: true,
    }));
  }

  const merged = [...own];
  for (const item of recent) {
    const dup = merged.some(
      (row) =>
        row.vehicleBrand === item.vehicleBrand &&
        row.vehicleModel === item.vehicleModel &&
        row.chargedAt === item.chargedAt,
    );
    if (!dup) merged.push(item);
  }
  merged.sort((a, b) => new Date(b.chargedAt).getTime() - new Date(a.chargedAt).getTime());
  const station = mapStation(payload.station);
  station.sockets = (payload.sockets || []).map(mapSocket);
  return { station, checkins: merged };
}

export async function getVehicles(): Promise<Vehicle[]> {
  if (!supabase) return demo.getVehicles() as Vehicle[];
  await ensureSession();
  const { data, error } = await supabase
    .from('user_vehicles')
    .select('id,brand,model,battery_kwh,is_default')
    .order('created_at', { ascending: true });
  if (error) throw error;
  const sockets = readSockets();
  return ((data as Record<string, unknown>[]) || []).map((row) => ({
    id: String(row.id),
    brand: String(row.brand),
    model: String(row.model || ''),
    batteryKwh: row.battery_kwh == null ? null : Number(row.battery_kwh),
    sockets: sockets[String(row.id)] || 'DC CCS + AC Type 2',
    isDefault: Boolean(row.is_default),
  }));
}

export async function saveVehicle(input: {
  id?: string;
  brand: string;
  model: string;
  batteryKwh?: number | null;
  sockets?: string;
}): Promise<Vehicle> {
  if (!supabase) return demo.saveVehicle(input) as Vehicle;
  const session = await ensureSession();
  if (!session) throw new Error('Oturum açılamadı');
  if (input.id) {
    const { error } = await supabase
      .from('user_vehicles')
      .update({
        brand: input.brand,
        model: input.model,
        battery_kwh: input.batteryKwh ?? null,
      })
      .eq('id', input.id);
    if (error) throw error;
    if (input.sockets) writeSocket(input.id, input.sockets);
    const vehicles = await getVehicles();
    return vehicles.find((item) => item.id === input.id) as Vehicle;
  }
  const existing = await getVehicles();
  const { data, error } = await supabase
    .from('user_vehicles')
    .insert({
      user_id: session.user.id,
      brand: input.brand,
      model: input.model,
      battery_kwh: input.batteryKwh ?? null,
      is_default: existing.length === 0,
    })
    .select('id,brand,model,battery_kwh,is_default')
    .single();
  if (error) throw error;
  const row = data as Record<string, unknown>;
  if (input.sockets) writeSocket(String(row.id), input.sockets);
  return {
    id: String(row.id),
    brand: String(row.brand),
    model: String(row.model || ''),
    batteryKwh: row.battery_kwh == null ? null : Number(row.battery_kwh),
    sockets: input.sockets || 'DC CCS + AC Type 2',
    isDefault: Boolean(row.is_default),
  };
}

export async function addCheckin(input: {
  stationNo: string;
  vehicle: Vehicle;
  connectorType: string;
  energyKwh: number | null;
  totalCostTry: number | null;
  status: 'success' | 'issue';
  issueTags?: string[];
  note: string;
}): Promise<void> {
  if (!supabase) {
    demo.addCheckin({
      stationNo: input.stationNo,
      vehicleId: input.vehicle.id,
      connectorType: input.connectorType,
      energyKwh: input.energyKwh,
      totalCostTry: input.totalCostTry,
      status: input.status,
      issueTags: input.issueTags || [],
      note: input.note,
    });
    return;
  }
  const session = await ensureSession();
  if (!session) throw new Error('Oturum açılamadı');
  const { error } = await supabase.from('charge_checkins').insert({
    user_id: session.user.id,
    station_no: input.stationNo,
    vehicle_id: input.vehicle.id,
    vehicle_brand: input.vehicle.brand,
    vehicle_model: input.vehicle.model,
    connector_type: input.connectorType,
    status: input.status,
    issue_tags: input.issueTags || [],
    energy_kwh: input.energyKwh,
    total_cost_try: input.totalCostTry,
    note: input.note || null,
  });
  if (error) throw error;
}

export async function updateCheckin(input: {
  id: string;
  connectorType: string;
  energyKwh: number | null;
  totalCostTry: number | null;
  status: 'success' | 'issue';
  issueTags?: string[];
  note: string;
}): Promise<void> {
  const id = assertOwnCheckinId(input.id);
  if (!supabase) {
    demo.updateCheckin(id, input);
    return;
  }
  const session = await ensureSession();
  if (!session) throw new Error('Oturum açılamadı');
  const { data, error } = await supabase
    .from('charge_checkins')
    .update({
      connector_type: input.connectorType,
      status: input.status,
      issue_tags: input.issueTags || [],
      energy_kwh: input.energyKwh,
      total_cost_try: input.totalCostTry,
      note: input.note || null,
    })
    .eq('id', id)
    .select('id');
  if (error) throw error;
  if (!data?.length) throw new Error('Kayıt güncellenemedi');
}

export async function deleteCheckin(id: string): Promise<Checkin> {
  const checkinId = assertOwnCheckinId(id);
  if (!supabase) return demo.deleteCheckin(checkinId) as Checkin;
  const session = await ensureSession();
  if (!session) throw new Error('Oturum açılamadı');
  const { data, error } = await supabase
    .from('charge_checkins')
    .delete()
    .eq('id', checkinId)
    .select(
      'id,station_no,vehicle_id,vehicle_brand,vehicle_model,connector_type,socket_type,energy_kwh,total_cost_try,status,issue_tags,note,charged_at',
    )
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('Kayıt silinemedi');
  const row = data as Record<string, unknown>;
  return {
    id: String(row.id),
    stationNo: String(row.station_no),
    vehicleId: row.vehicle_id ? String(row.vehicle_id) : null,
    vehicleBrand: String(row.vehicle_brand || ''),
    vehicleModel: String(row.vehicle_model || ''),
    connectorType: mapConnector(row.connector_type, row.socket_type),
    energyKwh: row.energy_kwh == null ? null : Number(row.energy_kwh),
    totalCostTry: row.total_cost_try == null ? null : Number(row.total_cost_try),
    status: row.status === 'issue' ? 'issue' : 'success',
    note: String(row.note || ''),
    issueTags: Array.isArray(row.issue_tags) ? (row.issue_tags as string[]) : [],
    chargedAt: String(row.charged_at),
    mine: true,
  };
}

export async function restoreCheckin(record: Checkin): Promise<void> {
  const id = assertOwnCheckinId(record.id);
  if (!supabase) {
    demo.restoreCheckin(record);
    return;
  }
  const session = await ensureSession();
  if (!session) throw new Error('Oturum açılamadı');
  const { error } = await supabase.from('charge_checkins').insert({
    id,
    user_id: session.user.id,
    station_no: record.stationNo,
    vehicle_id: record.vehicleId || null,
    vehicle_brand: record.vehicleBrand,
    vehicle_model: record.vehicleModel,
    connector_type: record.connectorType,
    status: record.status,
    issue_tags: record.issueTags || [],
    energy_kwh: record.energyKwh,
    total_cost_try: record.totalCostTry,
    note: record.note || null,
    charged_at: record.chargedAt,
  });
  if (error) throw error;
}

export async function getHistory(): Promise<Checkin[]> {
  if (!supabase) return demo.getHistory() as Checkin[];
  await ensureSession();
  const { data, error } = await supabase
    .from('charge_checkins')
    .select('id,station_no,vehicle_id,vehicle_brand,vehicle_model,connector_type,socket_type,energy_kwh,total_cost_try,status,issue_tags,note,charged_at,stations(name,network_brand)')
    .order('charged_at', { ascending: false });
  if (error) throw error;
  return ((data as Array<Record<string, unknown>>) || []).map((row) => {
    const station = (row.stations || {}) as Record<string, unknown>;
    return {
      id: String(row.id),
      stationNo: String(row.station_no),
      vehicleId: row.vehicle_id ? String(row.vehicle_id) : null,
      vehicleBrand: String(row.vehicle_brand || ''),
      vehicleModel: String(row.vehicle_model || ''),
      connectorType: mapConnector(row.connector_type, row.socket_type),
      energyKwh: row.energy_kwh == null ? null : Number(row.energy_kwh),
      totalCostTry: row.total_cost_try == null ? null : Number(row.total_cost_try),
      status: row.status === 'issue' ? 'issue' : 'success',
      issueTags: Array.isArray(row.issue_tags) ? (row.issue_tags as string[]) : [],
      note: String(row.note || ''),
      chargedAt: String(row.charged_at),
      stationName: String(station.name || row.station_no),
      networkBrand: String(station.network_brand || ''),
      mine: true,
    };
  });
}

export async function getSpendingSummary(): Promise<SpendingSummary[]> {
  if (!supabase) return demo.getSpendingSummary() as SpendingSummary[];
  await ensureSession();
  const { data, error } = await supabase.rpc('get_my_vehicle_spending_summary');
  if (error) throw error;
  await supabase.rpc('get_my_station_spending_history', { p_vehicle_id: null });
  return ((data as Record<string, unknown>[]) || []).map((row) => ({
    vehicleId: String(row.vehicle_id),
    brand: String(row.brand),
    model: String(row.model || ''),
    totalEnergyKwh: Number(row.total_energy_kwh) || 0,
    totalCostTry: Number(row.total_cost_try) || 0,
    checkinCount: Number(row.checkin_count) || 0,
  }));
}

export async function bootstrapSession() {
  if (!supabase) return;
  await ensureSession();
}
