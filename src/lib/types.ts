export type Theme = 'dark' | 'light';

export type StationSocket = {
  socketNo?: string;
  socketType?: string;
  connectorType: string;
  powerKw?: number | null;
};

export type Station = {
  stationNo: string;
  name: string;
  networkBrand: string;
  address: string;
  lat: number;
  lng: number;
  hasAc: boolean;
  hasDc: boolean;
  acSocketCount?: number;
  dcSocketCount?: number;
  maxPowerKw?: number | null;
  sockets?: StationSocket[];
  serviceType?: string;
  distanceM?: number;
};

export type Vehicle = {
  id: string;
  brand: string;
  model: string;
  batteryKwh?: number | null;
  sockets?: string;
  isDefault?: boolean;
};

export type Checkin = {
  id: string;
  stationNo: string;
  vehicleId?: string | null;
  vehicleBrand: string;
  vehicleModel: string;
  connectorType: string;
  energyKwh: number | null;
  totalCostTry: number | null;
  status: 'success' | 'issue';
  issueTags?: string[];
  note: string;
  chargedAt: string;
  mine?: boolean;
  stationName?: string;
  networkBrand?: string;
};

export type SpendingSummary = {
  vehicleId: string;
  brand: string;
  model: string;
  totalEnergyKwh: number;
  totalCostTry: number;
  checkinCount: number;
};

export type CurrentFilter = 'all' | 'ac' | 'dc';

export type Overlay =
  | { type: 'none' }
  | { type: 'search' }
  | { type: 'nearby' }
  | { type: 'station'; stationNo: string; current?: 'all' | 'ac' | 'dc' }
  | { type: 'stationHistory'; stationNo: string }
  | { type: 'entry'; stationNo: string; checkinId?: string }
  | { type: 'detail'; stationNo: string; checkinId?: string }
  | { type: 'done'; stationNo: string };
