import { useEffect, useRef } from 'react';
import maplibregl, { type Map as MapLibreMap, type Marker } from 'maplibre-gl';
import { pinKind } from '../lib/format.mjs';
import type { Station, Theme } from '../lib/types';

const STYLES = {
  dark: 'https://tiles.openfreemap.org/styles/dark',
  light: 'https://tiles.openfreemap.org/styles/positron',
};

type Props = {
  theme: Theme;
  stations: Station[];
  selectedNo?: string | null;
  origin: { lat: number; lng: number };
  currentFilter?: 'all' | 'ac' | 'dc';
  onSelect: (stationNo: string, current: 'ac' | 'dc' | '') => void;
  onClearSelection?: () => void;
  onMoveEnd: (bounds: { minLat: number; minLng: number; maxLat: number; maxLng: number }) => void;
  locateNonce: number;
};

export function MapView({
  theme,
  stations,
  selectedNo,
  origin,
  onSelect,
  onClearSelection,
  onMoveEnd,
  locateNonce,
  currentFilter = 'all',
}: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markersRef = useRef<Marker[]>([]);
  const meRef = useRef<Marker | null>(null);
  const onSelectRef = useRef(onSelect);
  const onClearSelectionRef = useRef(onClearSelection);
  const onMoveEndRef = useRef(onMoveEnd);
  onSelectRef.current = onSelect;
  onClearSelectionRef.current = onClearSelection;
  onMoveEndRef.current = onMoveEnd;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: STYLES[theme],
      center: [origin.lng, origin.lat],
      zoom: 14.2,
      attributionControl: { compact: true },
    });
    mapRef.current = map;
    const emitBounds = () => {
      const b = map.getBounds();
      onMoveEndRef.current({
        minLat: b.getSouth(),
        minLng: b.getWest(),
        maxLat: b.getNorth(),
        maxLng: b.getEast(),
      });
    };
    map.on('load', emitBounds);
    map.on('moveend', emitBounds);
    map.on('click', () => onClearSelectionRef.current?.());
    return () => {
      markersRef.current.forEach((marker) => marker.remove());
      meRef.current?.remove();
      map.remove();
      mapRef.current = null;
    };
    // Map is created once; theme/origin updates happen in later effects.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.setStyle(STYLES[theme]);
  }, [theme]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    markersRef.current.forEach((marker) => marker.remove());
    markersRef.current = stations.map((station) => {
      const selected = selectedNo === station.stationNo;
      const wrap = document.createElement('div');
      wrap.className = `pin-marker${selected ? ' sel' : ''}`;
      if (selected) {
        const tip = document.createElement('div');
        tip.className = 'pin-tip';
        tip.textContent = station.networkBrand || station.name;
        wrap.appendChild(tip);
      }
      const el = document.createElement('button');
      el.type = 'button';
      const kind = pinKind(station, currentFilter);
      el.className = `pin ${kind}${selected ? ' sel' : ''}`;
      el.setAttribute('aria-label', selected ? `${station.networkBrand} · ${station.name}` : station.name);
      el.setAttribute('aria-pressed', selected ? 'true' : 'false');
      el.addEventListener('click', (event) => {
        event.stopPropagation();
        onSelectRef.current(station.stationNo, kind === 'ac' || kind === 'dc' ? kind : '');
      });
      wrap.appendChild(el);
      const marker = new maplibregl.Marker({ element: wrap }).setLngLat([station.lng, station.lat]).addTo(map);
      if (selected) wrap.style.zIndex = '3';
      return marker;
    });
  }, [stations, selectedNo, theme, currentFilter]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    meRef.current?.remove();
    const el = document.createElement('div');
    el.className = 'me-dot';
    meRef.current = new maplibregl.Marker({ element: el }).setLngLat([origin.lng, origin.lat]).addTo(map);
  }, [origin.lat, origin.lng, theme]);

  useEffect(() => {
    if (!locateNonce) return;
    mapRef.current?.easeTo({ center: [origin.lng, origin.lat], zoom: 14.4, duration: 500 });
  }, [locateNonce, origin.lat, origin.lng]);

  return (
    <div className="map-wrap">
      <div ref={containerRef} />
    </div>
  );
}
