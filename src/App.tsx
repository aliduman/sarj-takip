import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { Icon } from './icons';
import { BrandLogo } from './components/BrandLogo';
import { DirectionsModal } from './components/DirectionsModal';
import { HistoryCalendar } from './components/HistoryCalendar';
import { MapView } from './components/MapView';
import { Onboarding } from './components/Onboarding';
import { Splash } from './components/Splash';
import { SwipeRecordRow } from './components/SwipeRecordRow';
import { TryMoneyInput } from './components/TryMoneyInput';
import {
  addCheckin,
  bootstrapSession,
  deleteCheckin,
  getHistory,
  getSpendingSummary,
  getStationDetail,
  getVehicles,
  listStationsInBounds,
  restoreCheckin,
  saveVehicle,
  searchStations,
  updateCheckin,
  usingDemo,
} from './lib/api';
import { canManageCheckin } from './lib/checkin-mutate.mjs';
import { BATTERY_OPTIONS, SOCKET_OPTIONS, VEHICLE_CATALOG } from './lib/demo-data.mjs';
import {
  chargeFormError,
  chargeFormFromCheckin,
  chargeFormValues,
  composeIssueNote,
  ISSUE_REASONS,
} from './lib/charge-form.mjs';
import {
  CURRENT_FILTERS,
  chargeDayKey,
  defaultDetailCurrent,
  filterCheckinsByDateRange,
  filterStationCheckins,
  filterStationsByCurrent,
  groupCheckinsByDay,
  hasMoreStationCheckins,
  isOwnVehicle,
  PERIODS,
  previewStationCheckins,
  summarizeBrandCheckins,
} from './lib/filters.mjs';
import {
  connectorKind,
  connectorLabel,
  defaultConnectorForStation,
  formatChargeClock,
  formatChargeTime,
  formatDistance,
  formatNumber,
  formatTryDisplay,
  groupStationSockets,
  socketSummary,
} from './lib/format.mjs';
import { DEFAULT_ORIGIN, sortByDistance } from './lib/geo.mjs';
import { detectPlatform, resolveOperatorAppLink } from './lib/operator-apps.mjs';
import { markOnboardingDone, shouldShowOnboarding } from './lib/onboarding.mjs';
import type { Checkin, CurrentFilter, Overlay, SpendingSummary, Station, Theme, Vehicle } from './lib/types';

const THEME_KEY = 'sarj-takip-theme';

function brandInitial(brand: string) {
  return (brand || '?').trim().charAt(0).toLocaleUpperCase('tr');
}

function CheckinAccordionList({
  records,
  openId,
  onToggle,
  primary,
  emptyLabel = 'Bu filtreye uyan şarj kaydı yok.',
  swipeOpenId,
  onSwipeOpenChange,
  onEdit,
  onDelete,
}: {
  records: Checkin[];
  openId: string | null;
  onToggle: (id: string | null) => void;
  primary: Vehicle | null;
  emptyLabel?: string;
  swipeOpenId: string | null;
  onSwipeOpenChange: (id: string | null) => void;
  onEdit: (record: Checkin) => void;
  onDelete: (record: Checkin) => void;
}) {
  return (
    <div className="acc-list">
      {records.length === 0 ? <p className="empty">{emptyLabel}</p> : null}
      {records.map((record) => {
        const open = openId === record.id;
        const mine = isOwnVehicle(record, primary);
        const manageable = canManageCheckin(record);
        return (
          <SwipeRecordRow
            key={record.id}
            recordId={record.id}
            enabled={manageable}
            openId={swipeOpenId}
            onOpenChange={onSwipeOpenChange}
            onEdit={() => onEdit(record)}
            onDelete={() => onDelete(record)}
          >
            <div className={`acc${mine ? ' mine' : ''}${open ? ' open' : ''}`}>
              <button className="acc-h" aria-expanded={open} onClick={() => onToggle(open ? null : record.id)}>
                <span className="acc-car">
                  {record.vehicleBrand} {record.vehicleModel}
                </span>
                <span className="acc-time">{formatChargeTime(record.chargedAt)}</span>
                <span className={`status ${record.status === 'issue' ? 'bad' : 'ok'}`}>
                  <span className="sd" />
                  {record.status === 'issue' ? 'Sorun yaşadı' : 'Sorunsuz'}
                </span>
                <svg className="i sm chev" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </button>
              {open ? (
                <div className="acc-b">
                  <div className="acc-in">
                    <div className="l2">
                      <span className={`sock ${connectorKind(record.connectorType)}`}>
                        {connectorLabel(record.connectorType)}
                      </span>
                      <span className="num">
                        <b>{record.energyKwh != null ? `${formatNumber(record.energyKwh)} kWh` : '—'}</b>
                      </span>
                      <span className="num">
                        <b>{record.totalCostTry != null ? `${formatNumber(record.totalCostTry)} TL` : '—'}</b>
                      </span>
                    </div>
                    {record.note ? (
                      <div className={`note${record.status === 'issue' ? ' issue' : ''}`}>“{record.note}”</div>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </div>
          </SwipeRecordRow>
        );
      })}
    </div>
  );
}

function CurrentFilterBar({
  value,
  onChange,
}: {
  value: CurrentFilter;
  onChange: (next: CurrentFilter) => void;
}) {
  return (
    <div className="current-filter" role="tablist" aria-label="Akım filtresi">
      {CURRENT_FILTERS.map((item: { id: string; label: string }) => (
        <button
          key={item.id}
          type="button"
          role="tab"
          aria-selected={value === item.id}
          onClick={() => onChange(item.id as CurrentFilter)}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

export default function App() {
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = localStorage.getItem(THEME_KEY);
    return saved === 'light' ? 'light' : 'dark';
  });
  const [ready, setReady] = useState(false);
  const [splashDone, setSplashDone] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState(() => shouldShowOnboarding());
  const [registerFromOnboarding, setRegisterFromOnboarding] = useState(false);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [stations, setStations] = useState<Station[]>([]);
  const [origin, setOrigin] = useState(DEFAULT_ORIGIN);
  const [locateNonce, setLocateNonce] = useState(0);
  const [view, setView] = useState<'map' | 'history'>('map');
  const [overlay, setOverlay] = useState<Overlay>({ type: 'none' });
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);
  const [addingVehicle, setAddingVehicle] = useState(false);
  const [history, setHistory] = useState<Checkin[]>([]);
  const [summaries, setSummaries] = useState<SpendingSummary[]>([]);
  const [stationDetail, setStationDetail] = useState<{ station: Station; checkins: Checkin[] } | null>(null);
  const [period, setPeriod] = useState('month');
  const [brandQuery, setBrandQuery] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Station[]>([]);
  const [directionsOpen, setDirectionsOpen] = useState(false);
  const directionsTriggerRef = useRef<HTMLButtonElement | null>(null);
  const [error, setError] = useState('');
  const [currentFilter, setCurrentFilter] = useState<CurrentFilter>('all');
  const [detailCurrent, setDetailCurrent] = useState<CurrentFilter>('all');
  const [historyFrom, setHistoryFrom] = useState('');
  const [historyTo, setHistoryTo] = useState('');
  const [pinnedNo, setPinnedNo] = useState<string | null>(null);
  const [stationHistoryFrom, setStationHistoryFrom] = useState('');
  const [stationHistoryTo, setStationHistoryTo] = useState('');
  const [swipeOpenId, setSwipeOpenId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Checkin | null>(null);
  const [editingCheckin, setEditingCheckin] = useState<Checkin | null>(null);
  const [editReturnOverlay, setEditReturnOverlay] = useState<Overlay>({ type: 'none' });
  const [toast, setToast] = useState<{ message: string; undo?: Checkin } | null>(null);
  const toastTimer = useRef<number | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const sheetDrag = useRef<{ startY: number; delta: number } | null>(null);

  const [brand, setBrand] = useState('Togg');
  const [model, setModel] = useState('T10X');
  const [battery, setBattery] = useState('');
  const [sockets, setSockets] = useState('DC CCS + AC Type 2');

  const [connector, setConnector] = useState('DC_CCS');
  const [energy, setEnergy] = useState('');
  const [price, setPrice] = useState('');
  const [status, setStatus] = useState<'success' | 'issue'>('success');
  const [issueReason, setIssueReason] = useState('');
  const [note, setNote] = useState('');

  const primary = vehicles.find((item) => item.isDefault) || vehicles[0] || null;
  const models = (VEHICLE_CATALOG as Record<string, string[]>)[brand] || [];

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  const refreshUser = useCallback(async () => {
    const [nextVehicles, nextHistory, nextSummary] = await Promise.all([
      getVehicles(),
      getHistory(),
      getSpendingSummary(),
    ]);
    setVehicles(nextVehicles);
    setHistory(nextHistory);
    setSummaries(nextSummary);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        await bootstrapSession();
        await refreshUser();
        const list = await listStationsInBounds({
          minLat: 40.95,
          minLng: 28.95,
          maxLat: 41.05,
          maxLng: 29.1,
        });
        setStations(list);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Veri yüklenemedi');
      } finally {
        setReady(true);
      }
    })();
  }, [refreshUser]);

  useEffect(() => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setOrigin({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLocateNonce((n) => n + 1);
      },
      () => undefined,
      { enableHighAccuracy: true, timeout: 6000 },
    );
  }, []);

  const visibleStations = useMemo(
    () => filterStationsByCurrent(stations, currentFilter) as Station[],
    [stations, currentFilter],
  );

  const nearby = useMemo(() => {
    const sorted = sortByDistance(visibleStations, origin) as Station[];
    const close = sorted.filter((station) => (station.distanceM ?? 0) <= 20000);
    return (close.length ? close : sorted).slice(0, 12);
  }, [visibleStations, origin]);

  const visibleSearchResults = useMemo(() => {
    const source = searchQuery.trim() ? searchResults : searchResults.length ? searchResults : stations;
    return filterStationsByCurrent(source, currentFilter) as Station[];
  }, [searchQuery, searchResults, stations, currentFilter]);

  const selectedStation =
    overlay.type === 'station' ||
    overlay.type === 'stationHistory' ||
    overlay.type === 'entry' ||
    overlay.type === 'detail' ||
    overlay.type === 'done'
      ? stations.find((item) => item.stationNo === overlay.stationNo) ||
        stationDetail?.station ||
        (editingCheckin && editingCheckin.stationNo === overlay.stationNo
          ? ({
              stationNo: editingCheckin.stationNo,
              name: editingCheckin.stationName || editingCheckin.stationNo,
              networkBrand: editingCheckin.networkBrand || '',
              address: '',
              lat: 0,
              lng: 0,
              hasAc: true,
              hasDc: true,
            } as Station)
          : null)
      : null;

  async function loadBounds(bounds: { minLat: number; minLng: number; maxLat: number; maxLng: number }) {
    try {
      const list = await listStationsInBounds(bounds);
      setStations((prev) => {
        const map = new Map(prev.map((item) => [item.stationNo, item]));
        for (const item of list) map.set(item.stationNo, item);
        return usingDemo() ? list : [...map.values()];
      });
    } catch {
      /* harita hareketinde sessiz kal */
    }
  }

  async function openStation(stationNo: string) {
    setPinnedNo(stationNo);
    setOverlay({ type: 'station', stationNo, current: defaultDetailCurrent() as CurrentFilter });
    setDetailCurrent(defaultDetailCurrent() as CurrentFilter);
    setPeriod('month');
    setBrandQuery('');
    setStationHistoryFrom('');
    setStationHistoryTo('');
    setDirectionsOpen(false);
    try {
      const detail = await getStationDetail(stationNo);
      setStationDetail(detail);
      setOpenId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'İstasyon yüklenemedi');
    }
  }

  function startEntry(stationNo: string, current?: CurrentFilter | '') {
    const station =
      (stationDetail?.station.stationNo === stationNo ? stationDetail.station : null) ||
      stations.find((item) => item.stationNo === stationNo) ||
      null;
    if (current === 'ac' && station?.hasAc) setConnector('AC_TYPE2');
    else if (current === 'dc' && station?.hasDc) {
      setConnector(defaultConnectorForStation({ ...station, hasAc: false }, primary));
    } else setConnector(defaultConnectorForStation(station, primary));
    setEnergy('');
    setPrice('');
    setStatus('success');
    setIssueReason('');
    setNote('');
    setError('');
    setEditingCheckin(null);
    setOverlay({ type: 'entry', stationNo });
  }

  function startEditCheckin(record: Checkin) {
    if (!canManageCheckin(record)) return;
    const form = chargeFormFromCheckin(record);
    setConnector(form.connector);
    setEnergy(form.energy);
    setPrice(form.price);
    setStatus(form.status === 'issue' ? 'issue' : 'success');
    setIssueReason(form.issueReason);
    setNote(form.note);
    setError('');
    setSwipeOpenId(null);
    setEditingCheckin(record);
    setEditReturnOverlay(overlay);
    setOverlay({ type: 'entry', stationNo: record.stationNo, checkinId: record.id });
  }

  function closeChargeForm() {
    if (editingCheckin) {
      setEditingCheckin(null);
      setOverlay(editReturnOverlay);
      return;
    }
    setOverlay({ type: 'none' });
  }

  function askDeleteCheckin(record: Checkin) {
    if (!canManageCheckin(record)) return;
    setSwipeOpenId(null);
    setPendingDelete(record);
  }

  function showToast(message: string, undo?: Checkin) {
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    setToast({ message, undo });
    toastTimer.current = window.setTimeout(() => setToast(null), 5000);
  }

  async function refreshAfterCheckinChange(stationNo?: string) {
    await refreshUser();
    const target = stationNo || stationDetail?.station.stationNo;
    if (!target) return;
    try {
      const detail = await getStationDetail(target);
      setStationDetail(detail);
    } catch {
      /* liste yenilemesi sessiz kalabilir */
    }
  }

  async function confirmDeleteCheckin() {
    if (!pendingDelete) return;
    const record = pendingDelete;
    setPendingDelete(null);
    try {
      const removed = await deleteCheckin(record.id);
      await refreshAfterCheckinChange(record.stationNo);
      showToast('Şarj kaydı silindi', { ...record, ...removed, mine: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kayıt silinemedi');
    }
  }

  async function undoDelete() {
    if (!toast?.undo) return;
    const record = toast.undo;
    setToast(null);
    try {
      await restoreCheckin(record);
      await refreshAfterCheckinChange(record.stationNo);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kayıt geri alınamadı');
    }
  }

  function closeSheet() {
    setOverlay({ type: 'none' });
  }

  function onSheetPointerDown(event: PointerEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement;
    if (target.closest('input, textarea, select, button, a')) return;
    if (target.closest('.sheet-body') && event.currentTarget.classList.contains('station-sheet')) return;
    sheetDrag.current = { startY: event.clientY, delta: 0 };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onSheetPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!sheetDrag.current || !sheetRef.current) return;
    const delta = Math.max(0, event.clientY - sheetDrag.current.startY);
    sheetDrag.current.delta = delta;
    sheetRef.current.classList.add('dragging');
    sheetRef.current.style.transform = `translateY(${delta}px)`;
  }

  function onSheetPointerUp() {
    if (!sheetRef.current) return;
    const delta = sheetDrag.current?.delta || 0;
    sheetDrag.current = null;
    sheetRef.current.classList.remove('dragging');
    sheetRef.current.style.transform = '';
    if (delta > 80) closeSheet();
  }

  function refreshChargeError(nextEnergy: string, nextPrice: string, nextStatus: 'success' | 'issue') {
    if (!error) return;
    setError(chargeFormError({ energy: nextEnergy, price: nextPrice, status: nextStatus }));
  }

  async function persistCharge() {
    if (!selectedStation) return;
    if (!editingCheckin && !primary) return;
    const parsed = chargeFormValues({ energy, price, status });
    if (parsed.error) {
      setError(parsed.error);
      return;
    }
    try {
      const payload = {
        connectorType: connector,
        energyKwh: parsed.energyKwh,
        totalCostTry: parsed.totalCostTry,
        status,
        issueTags: status === 'issue' && issueReason ? [issueReason] : [],
        note: status === 'issue' ? composeIssueNote(issueReason, note) : note,
      };
      if (editingCheckin) {
        await updateCheckin({ id: editingCheckin.id, ...payload });
        await refreshAfterCheckinChange(editingCheckin.stationNo);
        setEditingCheckin(null);
        setOverlay(editReturnOverlay);
        showToast('Şarj kaydı güncellendi');
        setError('');
        return;
      }
      await addCheckin({
        stationNo: selectedStation.stationNo,
        vehicle: primary as Vehicle,
        ...payload,
      });
      await refreshUser();
      setOverlay({ type: 'done', stationNo: selectedStation.stationNo });
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kayıt başarısız');
    }
  }

  async function submitVehicle() {
    if (!brand || !model) return;
    try {
      await saveVehicle({
        id: editingVehicle?.id,
        brand,
        model,
        batteryKwh: battery ? Number(battery) : null,
        sockets,
      });
      await refreshUser();
      setEditingVehicle(null);
      setAddingVehicle(false);
      setRegisterFromOnboarding(false);
      setView(editingVehicle || addingVehicle ? 'history' : 'map');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Araç kaydedilemedi');
    }
  }

  function beginEdit(vehicle?: Vehicle | null) {
    const current = vehicle || primary;
    setEditingVehicle(current);
    setAddingVehicle(!current);
    setBrand(current?.brand || 'Togg');
    setModel(current?.model || 'T10X');
    setBattery(current?.batteryKwh ? String(current.batteryKwh) : '');
    setSockets(current?.sockets || 'DC CCS + AC Type 2');
  }

  const currentStationCheckins = useMemo(() => {
    if (!stationDetail) return [];
    if (detailCurrent === 'all') return stationDetail.checkins;
    return stationDetail.checkins.filter((record) => connectorKind(record.connectorType) === detailCurrent);
  }, [stationDetail, detailCurrent]);

  const previewCheckins = useMemo(
    () => previewStationCheckins(currentStationCheckins) as Checkin[],
    [currentStationCheckins],
  );

  const showAllHistory = hasMoreStationCheckins(currentStationCheckins);

  const filteredCheckins = useMemo(() => {
    if (!stationDetail) return [];
    const list = filterStationCheckins(currentStationCheckins, { period, query: brandQuery }) as Checkin[];
    return filterCheckinsByDateRange(list, { from: stationHistoryFrom, to: stationHistoryTo }) as Checkin[];
  }, [stationDetail, currentStationCheckins, period, brandQuery, stationHistoryFrom, stationHistoryTo]);

  const brandSummaries = useMemo(
    () => summarizeBrandCheckins(currentStationCheckins) as Array<{ brand: string; label: string }>,
    [currentStationCheckins],
  );

  const stationHistoryRecordDays = useMemo(() => {
    const days = new Set<string>();
    for (const record of stationDetail?.checkins || []) {
      const day = chargeDayKey(record.chargedAt);
      if (day) days.add(day);
    }
    return days;
  }, [stationDetail]);

  const stationSockets = useMemo(
    () => (stationDetail ? (groupStationSockets(stationDetail.station) as Array<{ label: string; kind: string }>) : []),
    [stationDetail],
  );

  const operatorApp = stationDetail
    ? resolveOperatorAppLink(stationDetail.station.networkBrand, detectPlatform())
    : null;

  const historyGroups = useMemo(() => {
    const filtered = filterCheckinsByDateRange(history, { from: historyFrom, to: historyTo }) as Checkin[];
    return groupCheckinsByDay(filtered) as Array<{ day: string; label: string; records: Checkin[] }>;
  }, [history, historyFrom, historyTo]);

  const historyRecordDays = useMemo(() => {
    const days = new Set<string>();
    for (const record of history) {
      const day = chargeDayKey(record.chargedAt);
      if (day) days.add(day);
    }
    return days;
  }, [history]);

  const finishSplash = useCallback(() => setSplashDone(true), []);
  const showVehicleForm =
    ready && splashDone && !onboardingOpen && (registerFromOnboarding || Boolean(editingVehicle) || addingVehicle);
  const entryStation = selectedStation;
  const summaryFor = (vehicle: Vehicle) =>
    summaries.find((item) => item.vehicleId === vehicle.id) || {
      totalEnergyKwh: 0,
      totalCostTry: 0,
    };

  if (!splashDone || !ready) {
    return (
      <div className="app">
        <Splash onDone={finishSplash} />
      </div>
    );
  }

  if (onboardingOpen) {
    return (
      <Onboarding
        onSkip={() => {
          markOnboardingDone();
          setOnboardingOpen(false);
          setRegisterFromOnboarding(false);
          setView('map');
        }}
        onRegister={() => {
          markOnboardingDone();
          setOnboardingOpen(false);
          setRegisterFromOnboarding(true);
        }}
      />
    );
  }

  if (showVehicleForm) {
    return (
      <div className="app">
        <div className="screen">
          <div className="page" style={{ paddingTop: 72 }}>
            <div className="vehicle-desk">
              <h1 className="display">Aracını kaydet</h1>
              <p className="lead">Bir kez kaydet, şarj eklerken tekrar sormayalım.</p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 20, marginTop: 40 }}>
                <div className="field">
                  <label htmlFor="brand">Marka</label>
                  <select
                    id="brand"
                    className="select"
                    value={brand}
                    onChange={(event) => {
                      const next = event.target.value;
                      setBrand(next);
                      setModel(((VEHICLE_CATALOG as Record<string, string[]>)[next] || [''])[0]);
                    }}
                  >
                    {Object.keys(VEHICLE_CATALOG).map((item) => (
                      <option key={item}>{item}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="model">Model</label>
                  <select id="model" className="select" value={model} onChange={(event) => setModel(event.target.value)}>
                    {models.map((item) => (
                      <option key={item}>{item}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="battery">Batarya kapasitesi</label>
                  <select id="battery" className="select" value={battery} onChange={(event) => setBattery(event.target.value)}>
                    <option value="">Seç (isteğe bağlı)</option>
                    {BATTERY_OPTIONS.map((item: number) => (
                      <option key={item} value={item}>
                        {item} kWh
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="sockets">Soket</label>
                  <select id="sockets" className="select" value={sockets} onChange={(event) => setSockets(event.target.value)}>
                    {SOCKET_OPTIONS.map((item: string) => (
                      <option key={item}>{item}</option>
                    ))}
                  </select>
                </div>
              </div>
              {error ? <p className="empty">{error}</p> : null}
            </div>
          </div>
          <div className="page-foot">
            <div className="vehicle-desk">
              <button className="btn primary" onClick={submitVehicle}>
                Devam Et
              </button>
              {registerFromOnboarding ? (
                <div style={{ display: 'flex', justifyContent: 'center', marginTop: 8 }}>
                  <button
                    className="textlink"
                    type="button"
                    onClick={() => {
                      setRegisterFromOnboarding(false);
                      setView('map');
                    }}
                  >
                    Atla
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (view === 'history') {
    return (
      <div className="app history-page">
        <div className="screen">
          <div className="dtop history-top">
            <BrandLogo plain />
            <div className="right">
              <button className="iconbtn" aria-label="Harita" onClick={() => setView('map')}>
                <Icon name="pin" />
              </button>
            </div>
          </div>
          <div className="page" style={{ paddingTop: 64 }}>
            <div className="history-col">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h1 className="h1">Geçmişim</h1>
                <button className="iconbtn" aria-label="Harita" onClick={() => setView('map')}>
                  <Icon name="pin" />
                </button>
              </div>
              {vehicles.map((vehicle) => {
                const sum = summaryFor(vehicle);
                return (
                  <div key={vehicle.id} style={{ marginTop: 24 }}>
                    <div className="vehicle">
                      <span className="ic">
                        <Icon name="car" />
                      </span>
                      <span className="main">
                        <span className="t">
                          {vehicle.brand} {vehicle.model}
                        </span>
                        <span className="s">{(vehicle.sockets || 'DC CCS + AC Type 2').replace(' + ', ' · ')}</span>
                      </span>
                      <button className="textlink" style={{ padding: 0 }} onClick={() => beginEdit(vehicle)}>
                        Düzenle
                      </button>
                    </div>
                    <div className="summary" style={{ marginTop: 16 }}>
                      <div className="stat">
                        <div className="v num">
                          {formatNumber(sum.totalEnergyKwh)} <small>kWh</small>
                        </div>
                        <div className="k">Toplam kWh</div>
                      </div>
                      <div className="stat">
                        <div className="v num">
                          {formatNumber(sum.totalCostTry)} <small>TL</small>
                        </div>
                        <div className="k">Toplam TL</div>
                      </div>
                    </div>
                  </div>
                );
              })}
              <button className="textlink" onClick={() => beginEdit(null)}>
                Araç ekle
              </button>
              <div className="theme-row">
                <span className="sub">Tema</span>
                <button className="textlink" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
                  {theme === 'dark' ? 'Açık temaya geç' : 'Koyu temaya geç'}
                </button>
              </div>
              <h2 className="h2" style={{ fontSize: 17, margin: '32px 0 4px' }}>
                Şarj kayıtlarım
              </h2>
              <HistoryCalendar
                from={historyFrom}
                to={historyTo}
                recordDays={historyRecordDays}
                onChange={({ from, to }) => {
                  setHistoryFrom(from);
                  setHistoryTo(to);
                }}
              />
              {history.length === 0 ? <p className="empty">Henüz şarj kaydın yok.</p> : null}
              {history.length > 0 && historyGroups.length === 0 ? (
                <p className="empty">Bu tarihte şarj kaydı yok.</p>
              ) : null}
              {historyGroups.map((group) => (
                <section key={group.day}>
                  <h3 className="day-head">{group.label}</h3>
                  {group.records.map((record) => (
                    <SwipeRecordRow
                      key={record.id}
                      recordId={record.id}
                      enabled={canManageCheckin(record) || record.mine !== false}
                      openId={swipeOpenId}
                      onOpenChange={setSwipeOpenId}
                      onEdit={() => startEditCheckin({ ...record, mine: true })}
                      onDelete={() => askDeleteCheckin({ ...record, mine: true })}
                    >
                      <div className="rec">
                        <div className="l1">
                          <span className="car">{record.stationName}</span>
                          <span className="time">{formatChargeClock(record.chargedAt)}</span>
                        </div>
                        <div className="l2">
                          <span className={`sock ${connectorKind(record.connectorType)}`}>{connectorLabel(record.connectorType)}</span>
                          <span className="num">
                            <b>{record.energyKwh != null ? `${formatNumber(record.energyKwh)} kWh` : '—'}</b>
                          </span>
                          <span className="num">
                            <b>{record.totalCostTry != null ? `${formatNumber(record.totalCostTry)} TL` : '—'}</b>
                          </span>
                        </div>
                      </div>
                    </SwipeRecordRow>
                  ))}
                </section>
              ))}
            </div>
          </div>
          {overlay.type === 'entry' && entryStation ? (
            <>
              <div className="scrim" />
              <div className="center-card" role="dialog" aria-label="Şarj bilgisi">
                <div style={{ padding: '12px 24px 0' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 64 }}>
                    <button className="iconbtn plain" aria-label="Geri" onClick={closeChargeForm}>
                      <Icon name="back" />
                    </button>
                    <button className="iconbtn plain" aria-label="Kapat" onClick={closeChargeForm}>
                      <Icon name="close" />
                    </button>
                  </div>
                  <h1 className="h1">{editingCheckin ? 'Şarj kaydını düzenle' : 'Şarj bilgisi'}</h1>
                  <p className="lead" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    <Icon name="pin" small />
                    {entryStation.networkBrand} · {entryStation.name}
                  </p>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 28, marginTop: 36 }}>
                    <div className="field">
                      <span className="label">Soket</span>
                      <div className="socket-pick">
                        <button
                          className="socket-opt dc"
                          aria-pressed={connector === 'DC_CCS'}
                          onClick={() => setConnector('DC_CCS')}
                        >
                          <span className="top">
                            <span className="dot" />
                            DC CCS
                          </span>
                        </button>
                        <button
                          className="socket-opt ac"
                          aria-pressed={connector === 'AC_TYPE2'}
                          onClick={() => setConnector('AC_TYPE2')}
                        >
                          <span className="top">
                            <span className="dot" />
                            AC Type 2
                          </span>
                        </button>
                        <button
                          className="socket-opt dc chademo"
                          aria-pressed={connector === 'DC_CHADEMO'}
                          onClick={() => setConnector('DC_CHADEMO')}
                        >
                          <span className="top">
                            <span className="dot" />
                            CHAdeMO
                          </span>
                        </button>
                      </div>
                    </div>
                    <div className="field">
                      <label htmlFor="energy-history">Enerji (kWh)</label>
                      <div className="biginput">
                        <input
                          id="energy-history"
                          inputMode="decimal"
                          value={energy}
                          onChange={(event) => {
                            const value = event.target.value;
                            setEnergy(value);
                            refreshChargeError(value, price, 'success');
                          }}
                        />
                        <span className="unit">kWh</span>
                      </div>
                    </div>
                    <div className="field">
                      <label htmlFor="price-history">Fiyat (TL)</label>
                      <div className="biginput">
                        <TryMoneyInput
                          id="price-history"
                          value={price}
                          onValueChange={(value) => {
                            setPrice(value);
                            refreshChargeError(energy, value, 'success');
                          }}
                        />
                        <span className="unit">TL</span>
                      </div>
                    </div>
                  </div>
                  {error ? <p className="empty">{error}</p> : null}
                </div>
                <div style={{ padding: '24px 24px 24px' }}>
                  <button className="btn primary" onClick={persistCharge}>
                    Kaydet
                  </button>
                  <div style={{ display: 'flex', justifyContent: 'center', marginTop: 8 }}>
                    <button
                      className="textlink"
                      onClick={() => {
                        setError('');
                        setOverlay({
                          type: 'detail',
                          stationNo: entryStation.stationNo,
                          checkinId: editingCheckin?.id,
                        });
                      }}
                    >
                      + Detay ekle (isteğe bağlı)
                    </button>
                  </div>
                </div>
              </div>
            </>
          ) : null}
          {overlay.type === 'detail' && entryStation ? (
            <div className="screen" style={{ background: 'var(--bg)', zIndex: 6 }} role="dialog" aria-label="Detay ekle">
              <div className="page" style={{ paddingTop: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 64 }}>
                  <button
                    className="iconbtn plain"
                    aria-label="Geri"
                    onClick={() =>
                      setOverlay({
                        type: 'entry',
                        stationNo: entryStation.stationNo,
                        checkinId: editingCheckin?.id,
                      })
                    }
                  >
                    <Icon name="back" />
                  </button>
                  <button className="iconbtn plain" aria-label="Kapat" onClick={closeChargeForm}>
                    <Icon name="close" />
                  </button>
                </div>
                <h1 className="h1">Detay ekle</h1>
                <p className="lead">İsteğe bağlı. Boş bırakabilirsin.</p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 28, marginTop: 36 }}>
                  <div className="field">
                    <span className="label">Şarj nasıl geçti?</span>
                    <div className="socket-pick">
                      <button
                        className="socket-opt"
                        style={{ minHeight: 64 }}
                        aria-pressed={status === 'success'}
                        onClick={() => {
                          setStatus('success');
                          setIssueReason('');
                          refreshChargeError(energy, price, 'success');
                        }}
                      >
                        Sorunsuz
                      </button>
                      <button
                        className="socket-opt"
                        style={{ minHeight: 64 }}
                        aria-pressed={status === 'issue'}
                        onClick={() => {
                          setStatus('issue');
                          refreshChargeError(energy, price, 'issue');
                        }}
                      >
                        Sorun yaşadım
                      </button>
                    </div>
                  </div>
                  {status === 'issue' ? (
                    <div className="field">
                      <span className="label">Sorun nedeni</span>
                      <div className="issue-reasons" role="group" aria-label="Sorun nedeni">
                        {ISSUE_REASONS.map((item: { id: string; label: string }) => (
                          <button
                            key={item.id}
                            type="button"
                            className="issue-chip"
                            aria-pressed={issueReason === item.id}
                            onClick={() => setIssueReason(item.id)}
                          >
                            {item.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null}
                  <div className="field">
                    <label htmlFor="note-history">Not</label>
                    <div className="biginput note-box">
                      <textarea
                        id="note-history"
                        placeholder="Ör. 2. soket çalışmıyordu"
                        value={note}
                        onChange={(event) => setNote(event.target.value)}
                      />
                    </div>
                  </div>
                </div>
                {error ? <p className="empty">{error}</p> : null}
              </div>
              <div className="page-foot">
                <button className="btn primary" onClick={persistCharge}>
                  Kaydet
                </button>
              </div>
            </div>
          ) : null}
          {pendingDelete ? (
            <>
              <button className="scrim" aria-label="Vazgeç" onClick={() => setPendingDelete(null)} />
              <div className="sheet confirm-sheet" role="dialog" aria-modal="true" aria-label="Şarj kaydını sil">
                <div className="grabber" />
                <div className="sheet-head">
                  <h2 className="h2">Kaydı sil</h2>
                  <p className="lead">Bu şarj kaydını silmek istediğinize emin misiniz?</p>
                </div>
                <div className="confirm-actions">
                  <button className="btn secondary" type="button" onClick={() => setPendingDelete(null)}>
                    İptal
                  </button>
                  <button className="btn danger" type="button" onClick={confirmDeleteCheckin}>
                    Sil
                  </button>
                </div>
              </div>
            </>
          ) : null}
          {toast ? (
            <div className="toast" role="status">
              <span>{toast.message}</span>
              {toast.undo ? (
                <button className="textlink" type="button" onClick={undoDelete}>
                  Geri al
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div className="app">
      <div className="screen">
        <MapView
          theme={theme}
          stations={visibleStations}
          selectedNo={pinnedNo}
          origin={origin}
          currentFilter={currentFilter}
          onSelect={(stationNo) => openStation(stationNo)}
          onClearSelection={() => setPinnedNo(null)}
          onMoveEnd={loadBounds}
          locateNonce={locateNonce}
        />

        <div className="map-filter" role="tablist" aria-label="Akım filtresi">
          {CURRENT_FILTERS.map((item: { id: string; label: string }) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              data-current={item.id}
              aria-selected={currentFilter === item.id}
              onClick={() => setCurrentFilter(item.id as CurrentFilter)}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="map-top">
          <button className="iconbtn" aria-label="Ara ve filtrele" onClick={() => setOverlay({ type: 'search' })}>
            <Icon name="search" />
          </button>
          <button className="iconbtn" aria-label="Profil ve geçmiş" onClick={() => setView('history')}>
            <Icon name="user" />
          </button>
        </div>
        <div className="dtop">
          <BrandLogo />
          <div className="right">
            <button className="iconbtn" aria-label="Ara ve filtrele" onClick={() => setOverlay({ type: 'search' })}>
              <Icon name="search" />
            </button>
            <button className="iconbtn" aria-label="Profil ve geçmiş" onClick={() => setView('history')}>
              <Icon name="user" />
            </button>
          </div>
        </div>
        <button
          className="iconbtn locate"
          aria-label="Konumuma git"
          onClick={() => {
            if (!navigator.geolocation) {
              setLocateNonce((n) => n + 1);
              return;
            }
            navigator.geolocation.getCurrentPosition((pos) => {
              setOrigin({ lat: pos.coords.latitude, lng: pos.coords.longitude });
              setLocateNonce((n) => n + 1);
            });
          }}
        >
          <Icon name="locate" />
        </button>
        <div className="map-bottom">
          <button className="btn primary big-map" onClick={() => setOverlay({ type: 'nearby' })}>
            <Icon name="bolt" />
            Şarj Ettim
          </button>
        </div>

        {overlay.type === 'nearby' || overlay.type === 'search' ? (
          <>
            <button className="scrim" aria-label="Kapat" onClick={() => setOverlay({ type: 'none' })} />
            <div
              ref={sheetRef}
              className={`sheet ${overlay.type === 'nearby' ? 'near-sheet' : 'search-sheet'}`}
              role="dialog"
              onPointerDown={onSheetPointerDown}
              onPointerMove={onSheetPointerMove}
              onPointerUp={onSheetPointerUp}
              onPointerCancel={onSheetPointerUp}
            >
              <div className="grabber" />
              <div className="sheet-head">
                <div className="sheet-title-row">
                  <div>
                    <h2 className="h1" style={{ fontSize: 24 }}>
                      {overlay.type === 'nearby' ? 'Nerede şarj ettin?' : 'İstasyon ara'}
                    </h2>
                    <p className="lead" style={{ marginTop: 6 }}>
                      {overlay.type === 'nearby' ? 'Yakınındaki istasyonlar' : 'Ad, marka veya adres'}
                    </p>
                  </div>
                  <button className="iconbtn plain" aria-label="Kapat" onClick={closeSheet}>
                    <Icon name="close" />
                  </button>
                </div>
                <CurrentFilterBar value={currentFilter} onChange={setCurrentFilter} />
                {overlay.type === 'search' ? (
                  <label className="srch">
                    <Icon name="search" small />
                    <input
                      value={searchQuery}
                      placeholder="İstasyon veya marka ara..."
                      onChange={async (event) => {
                        const value = event.target.value;
                        setSearchQuery(value);
                        setSearchResults(await searchStations(value));
                      }}
                    />
                  </label>
                ) : null}
              </div>
              <div className="sheet-body">
                <div className="rows">
                  {overlay.type === 'search' && searchQuery.trim() && visibleSearchResults.length === 0 ? (
                    <p className="empty">Sonuç bulunamadı</p>
                  ) : null}
                  {(overlay.type === 'nearby' ? nearby : visibleSearchResults).map((station) => (
                    <button
                      className="row"
                      key={station.stationNo}
                      onClick={() => {
                        if (overlay.type === 'search') openStation(station.stationNo);
                        else startEntry(station.stationNo);
                      }}
                    >
                      <span className="brand-mark">{brandInitial(station.networkBrand)}</span>
                      <span className="main">
                        <span className="t">{station.name}</span>
                        <span className="s">
                          {station.networkBrand} · {socketSummary(station)}
                        </span>
                      </span>
                      {station.distanceM != null || overlay.type === 'nearby' ? (
                        <span className="dist num">{formatDistance(station.distanceM ?? 0)}</span>
                      ) : null}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </>
        ) : null}

        {overlay.type === 'station' && stationDetail ? (
          <div
            ref={sheetRef}
            className="sheet station-sheet"
            role="dialog"
            aria-label="İstasyon detayı"
            onPointerDown={onSheetPointerDown}
            onPointerMove={onSheetPointerMove}
            onPointerUp={onSheetPointerUp}
            onPointerCancel={onSheetPointerUp}
          >
            <div className="grabber" />
            <div className="sheet-head">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                <div>
                  <h2 className="h1" style={{ fontSize: 24 }}>
                    {stationDetail.station.name}
                  </h2>
                  <p className="lead" style={{ marginTop: 6 }}>
                    {stationDetail.station.networkBrand} · {stationDetail.station.address}
                  </p>
                </div>
                <button className="iconbtn plain" aria-label="Kapat" onClick={() => setOverlay({ type: 'none' })}>
                  <Icon name="close" />
                </button>
              </div>
              {stationSockets.length ? (
                <ul className="socket-list" aria-label="Soket listesi">
                  {stationSockets.map((socket) => (
                    <li key={socket.label} className={`sock ${socket.kind}`}>
                      {socket.label}
                    </li>
                  ))}
                </ul>
              ) : null}
              {stationDetail.station.hasAc || stationDetail.station.hasDc ? (
                <div className="detail-current" role="group" aria-label="Soket akımı">
                  <button
                    type="button"
                    aria-pressed={detailCurrent === 'all'}
                    onClick={() => setDetailCurrent('all')}
                  >
                    Tümü
                  </button>
                  {stationDetail.station.hasAc ? (
                    <button
                      type="button"
                      className="ac"
                      aria-pressed={detailCurrent === 'ac'}
                      onClick={() => setDetailCurrent('ac')}
                    >
                      AC
                    </button>
                  ) : null}
                  {stationDetail.station.hasDc ? (
                    <button
                      type="button"
                      className="dc"
                      aria-pressed={detailCurrent === 'dc'}
                      onClick={() => setDetailCurrent('dc')}
                    >
                      DC
                    </button>
                  ) : null}
                </div>
              ) : null}
              <div style={{ marginTop: 20 }}>
                <button
                  ref={directionsTriggerRef}
                  type="button"
                  className="btn secondary"
                  style={{ width: '100%' }}
                  aria-haspopup="dialog"
                  aria-expanded={directionsOpen}
                  onClick={() => setDirectionsOpen(true)}
                >
                  <Icon name="nav" small />
                  Yol tarifi
                </button>
                {operatorApp ? (
                  <a
                    className="btn secondary operator-app"
                    href={operatorApp.href}
                    target="_blank"
                    rel="noopener"
                  >
                    {operatorApp.label}
                  </a>
                ) : null}
              </div>
            </div>
            <div className="sheet-body">
              <h3 className="h2" style={{ fontSize: 17, margin: '16px 0 4px' }}>
                Bu istasyondaki şarjlar
              </h3>
              {brandSummaries.length ? (
                <ul className="brand-summary" aria-label="Marka özeti">
                  {brandSummaries.map((item) => (
                    <li key={item.brand}>{item.label}</li>
                  ))}
                </ul>
              ) : null}
              <CheckinAccordionList
                records={previewCheckins}
                openId={openId}
                onToggle={setOpenId}
                primary={primary}
                emptyLabel="Bu istasyonda henüz şarj kaydı yok."
                swipeOpenId={swipeOpenId}
                onSwipeOpenChange={setSwipeOpenId}
                onEdit={startEditCheckin}
                onDelete={askDeleteCheckin}
              />
              {showAllHistory ? (
                <button
                  className="btn secondary see-all-history"
                  type="button"
                  onClick={() => {
                    setBrandQuery('');
                    setPeriod('month');
                    setStationHistoryFrom('');
                    setStationHistoryTo('');
                    setOpenId(null);
                    setOverlay({ type: 'stationHistory', stationNo: stationDetail.station.stationNo });
                  }}
                >
                  Tümünü gör
                </button>
              ) : null}
            </div>
            <div className="sheet-foot">
              <button className="btn primary" onClick={() => startEntry(stationDetail.station.stationNo, detailCurrent)}>
                Burada Şarj Ettim
              </button>
            </div>
          </div>
        ) : null}

        {overlay.type === 'stationHistory' && stationDetail ? (
          <div className="screen station-history-page" role="dialog" aria-label="İstasyon şarj geçmişi">
            <div className="page">
              <div className="station-history-head">
                <button
                  className="iconbtn plain"
                  aria-label="Geri"
                  onClick={() =>
                    setOverlay({
                      type: 'station',
                      stationNo: stationDetail.station.stationNo,
                      current: detailCurrent,
                    })
                  }
                >
                  <Icon name="back" />
                </button>
                <button
                  className="iconbtn plain"
                  aria-label="Kapat"
                  onClick={() => setOverlay({ type: 'none' })}
                >
                  <Icon name="close" />
                </button>
              </div>
              <h1 className="h1" style={{ fontSize: 24 }}>
                Bu istasyondaki şarjlar
              </h1>
              <p className="lead" style={{ marginTop: 6 }}>
                {stationDetail.station.networkBrand} · {stationDetail.station.name}
              </p>
              {stationDetail.station.hasAc || stationDetail.station.hasDc ? (
                <div className="detail-current" role="group" aria-label="Soket akımı">
                  <button type="button" aria-pressed={detailCurrent === 'all'} onClick={() => setDetailCurrent('all')}>
                    Tümü
                  </button>
                  {stationDetail.station.hasAc ? (
                    <button
                      type="button"
                      className="ac"
                      aria-pressed={detailCurrent === 'ac'}
                      onClick={() => setDetailCurrent('ac')}
                    >
                      AC
                    </button>
                  ) : null}
                  {stationDetail.station.hasDc ? (
                    <button
                      type="button"
                      className="dc"
                      aria-pressed={detailCurrent === 'dc'}
                      onClick={() => setDetailCurrent('dc')}
                    >
                      DC
                    </button>
                  ) : null}
                </div>
              ) : null}
              <div className="seg4" role="tablist" aria-label="Zaman filtresi">
                {PERIODS.map((item: { id: string; label: string }) => (
                  <button
                    key={item.id}
                    role="tab"
                    aria-selected={period === item.id}
                    onClick={() => setPeriod(item.id)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <label className="srch">
                <Icon name="search" small />
                <input
                  type="search"
                  placeholder="Marka veya model ara..."
                  aria-label="Marka veya model ara"
                  value={brandQuery}
                  onChange={(event) => setBrandQuery(event.target.value)}
                />
              </label>
              <HistoryCalendar
                from={stationHistoryFrom}
                to={stationHistoryTo}
                recordDays={stationHistoryRecordDays}
                onChange={({ from, to }) => {
                  setStationHistoryFrom(from);
                  setStationHistoryTo(to);
                }}
              />
              <div style={{ marginTop: 12, paddingBottom: 32 }}>
                <CheckinAccordionList
                  records={filteredCheckins}
                  openId={openId}
                  onToggle={setOpenId}
                  primary={primary}
                  swipeOpenId={swipeOpenId}
                  onSwipeOpenChange={setSwipeOpenId}
                  onEdit={startEditCheckin}
                  onDelete={askDeleteCheckin}
                />
              </div>
            </div>
          </div>
        ) : null}

        {overlay.type === 'entry' && entryStation ? (
          <>
            <div className="scrim" />
            <div className="center-card" role="dialog" aria-label="Şarj bilgisi">
              <div style={{ padding: '12px 24px 0' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 64 }}>
                  <button
                    className="iconbtn plain"
                    aria-label="Geri"
                    onClick={() => (editingCheckin ? closeChargeForm() : setOverlay({ type: 'nearby' }))}
                  >
                    <Icon name="back" />
                  </button>
                  <button
                    className="iconbtn plain"
                    aria-label="Kapat"
                    onClick={() => (editingCheckin ? closeChargeForm() : setOverlay({ type: 'none' }))}
                  >
                    <Icon name="close" />
                  </button>
                </div>
                <h1 className="h1">{editingCheckin ? 'Şarj kaydını düzenle' : 'Şarj bilgisi'}</h1>
                <p className="lead" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <Icon name="pin" small />
                  {entryStation.networkBrand} · {entryStation.name}
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 28, marginTop: 36 }}>
                  <div className="field">
                    <span className="label">Soket</span>
                    <div className="socket-pick">
                      <button
                        className="socket-opt dc"
                        aria-pressed={connector === 'DC_CCS'}
                        onClick={() => setConnector('DC_CCS')}
                      >
                        <span className="top">
                          <span className="dot" />
                          DC CCS
                        </span>
                      </button>
                      <button
                        className="socket-opt ac"
                        aria-pressed={connector === 'AC_TYPE2'}
                        onClick={() => setConnector('AC_TYPE2')}
                      >
                        <span className="top">
                          <span className="dot" />
                          AC Type 2
                        </span>
                      </button>
                      <button
                        className="socket-opt dc chademo"
                        aria-pressed={connector === 'DC_CHADEMO'}
                        onClick={() => setConnector('DC_CHADEMO')}
                      >
                        <span className="top">
                          <span className="dot" />
                          CHAdeMO
                        </span>
                      </button>
                    </div>
                  </div>
                  <div className="field">
                    <label htmlFor="energy">Enerji (kWh)</label>
                    <div className="biginput">
                      <input
                        id="energy"
                        inputMode="decimal"
                        value={energy}
                        onChange={(event) => {
                          const value = event.target.value;
                          setEnergy(value);
                          refreshChargeError(value, price, 'success');
                        }}
                      />
                      <span className="unit">kWh</span>
                    </div>
                  </div>
                  <div className="field">
                    <label htmlFor="price">Fiyat (TL)</label>
                    <div className="biginput">
                      <TryMoneyInput
                        id="price"
                        value={price}
                        onValueChange={(value) => {
                          setPrice(value);
                          refreshChargeError(energy, value, 'success');
                        }}
                      />
                      <span className="unit">TL</span>
                    </div>
                  </div>
                </div>
                {error ? <p className="empty">{error}</p> : null}
              </div>
              <div style={{ padding: '24px 24px 24px' }}>
                <button className="btn primary" onClick={persistCharge}>
                  Kaydet
                </button>
                <div style={{ display: 'flex', justifyContent: 'center', marginTop: 8 }}>
                  <button
                    className="textlink"
                    onClick={() => {
                      setError('');
                      setOverlay({
                        type: 'detail',
                        stationNo: entryStation.stationNo,
                        checkinId: editingCheckin?.id,
                      });
                    }}
                  >
                    + Detay ekle (isteğe bağlı)
                  </button>
                </div>
              </div>
            </div>
          </>
        ) : null}

        {overlay.type === 'detail' && entryStation ? (
          <div className="screen" style={{ background: 'var(--bg)', zIndex: 6 }} role="dialog" aria-label="Detay ekle">
            <div className="page" style={{ paddingTop: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 64 }}>
                <button
                  className="iconbtn plain"
                  aria-label="Geri"
                  onClick={() =>
                    setOverlay({
                      type: 'entry',
                      stationNo: entryStation.stationNo,
                      checkinId: editingCheckin?.id,
                    })
                  }
                >
                  <Icon name="back" />
                </button>
                <button
                  className="iconbtn plain"
                  aria-label="Kapat"
                  onClick={() => (editingCheckin ? closeChargeForm() : setOverlay({ type: 'none' }))}
                >
                  <Icon name="close" />
                </button>
              </div>
              <h1 className="h1">Detay ekle</h1>
              <p className="lead">İsteğe bağlı. Boş bırakabilirsin.</p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 28, marginTop: 36 }}>
                <div className="field">
                  <span className="label">Şarj nasıl geçti?</span>
                  <div className="socket-pick">
                    <button
                      className="socket-opt"
                      style={{ minHeight: 64 }}
                      aria-pressed={status === 'success'}
                      onClick={() => {
                        setStatus('success');
                        setIssueReason('');
                        refreshChargeError(energy, price, 'success');
                      }}
                    >
                      Sorunsuz
                    </button>
                    <button
                      className="socket-opt"
                      style={{ minHeight: 64 }}
                      aria-pressed={status === 'issue'}
                      onClick={() => {
                        setStatus('issue');
                        refreshChargeError(energy, price, 'issue');
                      }}
                    >
                      Sorun yaşadım
                    </button>
                  </div>
                </div>
                {status === 'issue' ? (
                  <div className="field">
                    <span className="label">Sorun nedeni</span>
                    <div className="issue-reasons" role="group" aria-label="Sorun nedeni">
                      {ISSUE_REASONS.map((item: { id: string; label: string }) => (
                        <button
                          key={item.id}
                          type="button"
                          className="issue-chip"
                          aria-pressed={issueReason === item.id}
                          onClick={() => setIssueReason(item.id)}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}
                <div className="field">
                  <label htmlFor="note">Not</label>
                  <div className="biginput note-box">
                    <textarea
                      id="note"
                      placeholder="Ör. 2. soket çalışmıyordu"
                      value={note}
                      onChange={(event) => setNote(event.target.value)}
                    />
                  </div>
                </div>
              </div>
              {error ? <p className="empty">{error}</p> : null}
            </div>
            <div className="page-foot">
              <button className="btn primary" onClick={persistCharge}>
                Kaydet
              </button>
              <div style={{ display: 'flex', justifyContent: 'center', marginTop: 8 }}>
                <button className="textlink" onClick={persistCharge}>
                  Atla
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {overlay.type === 'done' && entryStation ? (
          <div className="screen" style={{ background: 'var(--bg)', zIndex: 6 }} role="dialog" aria-label="Kaydedildi">
            <div className="done">
              <div className="circle">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="m5 12.5 4.5 4.5L19 7.5" />
                </svg>
              </div>
              <h1 className="h1">Kaydedildi</h1>
              <p className="lead">
                {entryStation.networkBrand} · {entryStation.name}
                <br />
                {connectorLabel(connector)}
                {energy ? ` · ${energy} kWh` : ''}
                {price ? ` · ${formatTryDisplay(price)} TL` : ''}
              </p>
            </div>
            <div className="page-foot">
              <button className="btn primary" onClick={() => setOverlay({ type: 'none' })}>
                Haritaya dön
              </button>
            </div>
          </div>
        ) : null}

        <DirectionsModal
          open={directionsOpen}
          station={stationDetail?.station ?? null}
          onClose={() => setDirectionsOpen(false)}
          triggerRef={directionsTriggerRef}
        />

        {pendingDelete ? (
          <>
            <button className="scrim" aria-label="Vazgeç" onClick={() => setPendingDelete(null)} />
            <div className="sheet confirm-sheet" role="dialog" aria-modal="true" aria-label="Şarj kaydını sil">
              <div className="grabber" />
              <div className="sheet-head">
                <h2 className="h2">Kaydı sil</h2>
                <p className="lead">Bu şarj kaydını silmek istediğinize emin misiniz?</p>
              </div>
              <div className="confirm-actions">
                <button className="btn secondary" type="button" onClick={() => setPendingDelete(null)}>
                  İptal
                </button>
                <button className="btn danger" type="button" onClick={confirmDeleteCheckin}>
                  Sil
                </button>
              </div>
            </div>
          </>
        ) : null}
        {toast ? (
          <div className="toast" role="status">
            <span>{toast.message}</span>
            {toast.undo ? (
              <button className="textlink" type="button" onClick={undoDelete}>
                Geri al
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
