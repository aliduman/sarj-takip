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
  onMoveEnd: (bounds: { minLat: number; minLng: number; maxLat: number; maxLng: number }) => void;
  locateNonce: number;
};

export function MapView({ theme, stations, selectedNo, origin, onSelect, onMoveEnd, locateNonce, currentFilter = 'all' }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markersRef = useRef<Marker[]>([]);
  const meRef = useRef<Marker | null>(null);
  const onSelectRef = useRef(onSelect);
  const onMoveEndRef = useRef(onMoveEnd);
  onSelectRef.current = onSelect;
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
      const el = document.createElement('button');
      el.type = 'button';
      const kind = pinKind(station, currentFilter);
      el.className = `pin ${kind}${selectedNo === station.stationNo ? ' sel' : ''}`;
      el.setAttribute('aria-label', station.name);
      el.addEventListener('click', (event) => {
        event.stopPropagation();
        onSelectRef.current(station.stationNo, kind === 'ac' || kind === 'dc' ? kind : '');
      });
      return new maplibregl.Marker({ element: el }).setLngLat([station.lng, station.lat]).addTo(map);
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
