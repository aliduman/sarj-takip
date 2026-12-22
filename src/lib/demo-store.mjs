import { DEMO_STATIONS, createSeedCheckins } from './demo-data.mjs';
import { searchStationsByQuery } from './filters.mjs';

const STORAGE_KEY = 'sarj-takip-demo-v22';

function uid(prefix) {
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

function emptyState() {
  return {
    vehicles: [],
    myCheckins: [],
    communityCheckins: createSeedCheckins(),
  };
}

export function createDemoStore(storage = globalThis.localStorage) {
  function read() {
    try {
      const raw = storage?.getItem(STORAGE_KEY);
      if (!raw) return emptyState();
      const parsed = JSON.parse(raw);
      return {
        vehicles: parsed.vehicles || [],
        myCheckins: parsed.myCheckins || [],
        communityCheckins: parsed.communityCheckins?.length
          ? parsed.communityCheckins
          : createSeedCheckins(),
      };
    } catch {
      return emptyState();
    }
  }

  function write(state) {
    storage?.setItem(STORAGE_KEY, JSON.stringify(state));
    return state;
  }

  function allCheckins(state) {
    return [...state.myCheckins, ...state.communityCheckins].sort(
      (a, b) => new Date(b.chargedAt) - new Date(a.chargedAt),
    );
  }

  return {
    mode: 'demo',
    listStations() {
      return DEMO_STATIONS.map((station) => ({ ...station }));
    },
    getStation(stationNo) {
      return DEMO_STATIONS.find((station) => station.stationNo === stationNo) || null;
    },
    getStationDetail(stationNo) {
      const station = this.getStation(stationNo);
      if (!station) return null;
      const checkins = allCheckins(read()).filter((item) => item.stationNo === stationNo);
      return { station, checkins };
    },
    getVehicles() {
      return read().vehicles;
    },
    getPrimaryVehicle() {
      const vehicles = read().vehicles;
      return vehicles.find((vehicle) => vehicle.isDefault) || vehicles[0] || null;
    },
    saveVehicle(input) {
      const state = read();
      if (input.id) {
        state.vehicles = state.vehicles.map((vehicle) =>
          vehicle.id === input.id
            ? {
                ...vehicle,
                brand: input.brand,
                model: input.model,
                batteryKwh: input.batteryKwh ?? vehicle.batteryKwh ?? null,
                sockets: input.sockets || vehicle.sockets,
              }
            : vehicle,
        );
      } else {
        const vehicle = {
          id: uid('veh'),
          brand: input.brand,
          model: input.model,
          batteryKwh: input.batteryKwh ?? null,
          sockets: input.sockets || 'DC CCS + AC Type 2',
          isDefault: state.vehicles.length === 0,
        };
        state.vehicles.push(vehicle);
      }
      write(state);
      return this.getPrimaryVehicle();
    },
    addCheckin(input) {
      const state = read();
      const vehicle = state.vehicles.find((item) => item.id === input.vehicleId) || state.vehicles[0];
      const record = {
        id: uid('chk'),
        stationNo: input.stationNo,
        vehicleId: vehicle?.id || null,
        vehicleBrand: vehicle?.brand || input.vehicleBrand,
        vehicleModel: vehicle?.model || input.vehicleModel,
        connectorType: input.connectorType,
        energyKwh: input.energyKwh == null || input.energyKwh === '' ? null : Number(input.energyKwh),
        totalCostTry: input.totalCostTry == null || input.totalCostTry === '' ? null : Number(input.totalCostTry),
        status: input.status === 'issue' ? 'issue' : 'success',
        issueTags: input.issueTags || [],
        note: input.note || '',
        chargedAt: new Date().toISOString(),
        mine: true,
      };
      state.myCheckins.unshift(record);
      write(state);
      return record;
    },
    getHistory() {
      const state = read();
      return state.myCheckins
        .map((record) => {
          const station = DEMO_STATIONS.find((item) => item.stationNo === record.stationNo);
          return {
            ...record,
            stationName: station?.name || record.stationNo,
            networkBrand: station?.networkBrand || '',
          };
        })
        .sort((a, b) => new Date(b.chargedAt) - new Date(a.chargedAt));
    },
    updateCheckin(id, input) {
      const state = read();
      const index = state.myCheckins.findIndex((item) => item.id === id);
      if (index < 0) throw new Error('Kayıt bulunamadı');
      const current = state.myCheckins[index];
      const next = {
        ...current,
        connectorType: input.connectorType || current.connectorType,
        energyKwh: input.energyKwh == null || input.energyKwh === '' ? null : Number(input.energyKwh),
        totalCostTry: input.totalCostTry == null || input.totalCostTry === '' ? null : Number(input.totalCostTry),
        status: input.status === 'issue' ? 'issue' : 'success',
        issueTags: input.issueTags || [],
        note: input.note || '',
        mine: true,
      };
      state.myCheckins[index] = next;
      write(state);
      return next;
    },
    deleteCheckin(id) {
      const state = read();
      const index = state.myCheckins.findIndex((item) => item.id === id);
      if (index < 0) throw new Error('Kayıt bulunamadı');
      const [removed] = state.myCheckins.splice(index, 1);
      write(state);
      return removed;
    },
    restoreCheckin(record) {
      if (!record?.id) throw new Error('Kayıt bulunamadı');
      const state = read();
      if (state.myCheckins.some((item) => item.id === record.id)) return record;
      state.myCheckins.unshift({ ...record, mine: true });
      write(state);
      return record;
    },
    getSpendingSummary() {
      const state = read();
      return state.vehicles.map((vehicle) => {
        const rows = state.myCheckins.filter((item) => item.vehicleId === vehicle.id);
        return {
          vehicleId: vehicle.id,
          brand: vehicle.brand,
          model: vehicle.model,
          totalEnergyKwh: rows.reduce((sum, row) => sum + (row.energyKwh == null ? 0 : Number(row.energyKwh) || 0), 0),
          totalCostTry: rows.reduce((sum, row) => sum + (row.totalCostTry == null ? 0 : Number(row.totalCostTry) || 0), 0),
          checkinCount: rows.length,
        };
      });
    },
    searchStations(query) {
      return searchStationsByQuery(this.listStations(), query);
    },
  };
}
