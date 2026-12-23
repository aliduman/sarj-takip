import { useEffect, useMemo, useRef, type PointerEvent, type RefObject } from 'react';
import { Icon } from '../icons';
import { directionAppOptions, mapsLinks, openMapDirections } from '../lib/format.mjs';
import { detectPlatform } from '../lib/operator-apps.mjs';
import type { Station } from '../lib/types';

type Props = {
  open: boolean;
  station: Station | null;
  onClose: () => void;
  triggerRef: RefObject<HTMLButtonElement | null>;
};

export function DirectionsModal({ open, station, onClose, triggerRef }: Props) {
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const sheetDrag = useRef<{ startY: number; delta: number } | null>(null);
  const titleId = 'directions-modal-title';

  const platform = useMemo(() => detectPlatform(), [open]);
  const options = useMemo(() => directionAppOptions(platform), [platform]);
  const links = useMemo(() => (station ? mapsLinks(station) : null), [station]);

  useEffect(() => {
    if (!open || !sheetRef.current) return;
    const root = sheetRef.current;
    const focusable = Array.from(
      root.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'),
    ).filter((el) => !el.hasAttribute('disabled'));
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    first?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== 'Tab' || focusable.length === 0) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      triggerRef.current?.focus();
    };
  }, [open, onClose, triggerRef]);

  function closeAndReset() {
    if (sheetRef.current) {
      sheetRef.current.classList.remove('dragging');
      sheetRef.current.style.transform = '';
    }
    sheetDrag.current = null;
    onClose();
  }

  function onSheetPointerDown(event: PointerEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement;
    if (target.closest('input, textarea, select, button, a')) return;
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
    if (delta > 80) closeAndReset();
  }

  if (!open || !station || !links) return null;

  return (
    <div className="directions-overlay">
      <button className="scrim" type="button" aria-label="Kapat" onClick={closeAndReset} />
      <div
        ref={sheetRef}
        className="sheet directions-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onPointerDown={onSheetPointerDown}
        onPointerMove={onSheetPointerMove}
        onPointerUp={onSheetPointerUp}
        onPointerCancel={onSheetPointerUp}
      >
        <div className="grabber" />
        <div className="sheet-head">
          <div className="sheet-title-row">
            <h2 className="h2" id={titleId} style={{ fontSize: 20 }}>
              Yol tarifi için uygulama seçin
            </h2>
            <button className="iconbtn plain" aria-label="Kapat" type="button" onClick={closeAndReset}>
              <Icon name="close" />
            </button>
          </div>
        </div>
        <div className="sheet-body">
          <ul className="directions-app-list">
            {options.map((option) => (
              <li key={option.id}>
                <button
                  type="button"
                  className="btn secondary directions-app-btn"
                  onClick={() => {
                    openMapDirections(option.id, links);
                    closeAndReset();
                  }}
                >
                  {option.label}
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div className="sheet-foot">
          <button type="button" className="btn secondary directions-cancel-btn" onClick={closeAndReset}>
            İptal
          </button>
        </div>
      </div>
    </div>
  );
}