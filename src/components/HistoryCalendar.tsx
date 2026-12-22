import { useMemo, useRef, useState, type PointerEvent } from 'react';
import { formatDayHeading } from '../lib/filters.mjs';
import { formatCalendarRange } from '../lib/format.mjs';
import { Icon } from '../icons';

const WEEKDAYS = ['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pz'];
const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];

function ymd(year: number, month: number, day: number) {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function parseYmd(value: string) {
  const [year, month, day] = value.split('-').map(Number);
  return { year, month: month - 1, day };
}

type Props = {
  from: string;
  to: string;
  onChange: (next: { from: string; to: string }) => void;
  recordDays?: Set<string>;
};

function CalendarGrid({
  from,
  to,
  onChange,
  recordDays,
}: {
  from: string;
  to: string;
  onChange: (next: { from: string; to: string }) => void;
  recordDays: Set<string>;
}) {
  const initial = from
    ? parseYmd(from)
    : (() => {
        const now = new Date();
        return { year: now.getFullYear(), month: now.getMonth(), day: now.getDate() };
      })();
  const [cursor, setCursor] = useState({ year: initial.year, month: initial.month });

  const cells = useMemo(() => {
    const first = new Date(cursor.year, cursor.month, 1);
    const startWeekday = (first.getDay() + 6) % 7;
    const daysInMonth = new Date(cursor.year, cursor.month + 1, 0).getDate();
    const items: Array<{ key: string; day?: number; value?: string }> = [];
    for (let i = 0; i < startWeekday; i += 1) items.push({ key: `e-${i}` });
    for (let day = 1; day <= daysInMonth; day += 1) {
      const value = ymd(cursor.year, cursor.month, day);
      items.push({ key: value, day, value });
    }
    return items;
  }, [cursor.month, cursor.year]);

  const rangeStart = from && to ? (from <= to ? from : to) : from || to;
  const rangeEnd = from && to ? (from <= to ? to : from) : from || to;

  function pick(value: string) {
    if (!from || (from && to && from !== to)) {
      onChange({ from: value, to: value });
      return;
    }
    if (from === value) {
      onChange({ from: value, to: value });
      return;
    }
    onChange(from < value ? { from, to: value } : { from: value, to: from });
  }

  const hint = !from
    ? 'Tek gün veya aralık seç'
    : from === to
      ? 'Aralık için ikinci günü seç'
      : formatCalendarRange(from, to);

  return (
    <div className="history-cal">
      <div className="history-cal-nav">
        <button
          className="iconbtn plain"
          type="button"
          aria-label="Önceki ay"
          onClick={() =>
            setCursor((prev) => (prev.month === 0 ? { year: prev.year - 1, month: 11 } : { year: prev.year, month: prev.month - 1 }))
          }
        >
          ‹
        </button>
        <strong>
          {MONTHS[cursor.month]} {cursor.year}
        </strong>
        <button
          className="iconbtn plain"
          type="button"
          aria-label="Sonraki ay"
          onClick={() =>
            setCursor((prev) => (prev.month === 11 ? { year: prev.year + 1, month: 0 } : { year: prev.year, month: prev.month + 1 }))
          }
        >
          ›
        </button>
      </div>
      <div className="history-cal-grid" role="grid" aria-label="Şarj takvimi">
        {WEEKDAYS.map((label) => (
          <span key={label}>{label}</span>
        ))}
        {cells.map((cell) =>
          cell.value ? (
            <button
              key={cell.key}
              type="button"
              className={`${rangeStart && rangeEnd && cell.value >= rangeStart && cell.value <= rangeEnd ? 'in-range' : ''}${
                cell.value === from || cell.value === to ? ' selected' : ''
              }`}
              aria-pressed={cell.value === from || cell.value === to}
              onClick={() => pick(cell.value!)}
            >
              <span className="history-cal-day">{cell.day}</span>
              <span className={`history-cal-dot${recordDays.has(cell.value) ? '' : ' empty'}`} aria-hidden />
            </button>
          ) : (
            <span key={cell.key} />
          ),
        )}
      </div>
      <div className="history-cal-actions">
        <span className="history-cal-hint">{hint}</span>
      </div>
    </div>
  );
}

export function HistoryCalendar({ from, to, onChange, recordDays }: Props) {
  const [open, setOpen] = useState(false);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const sheetDrag = useRef<{ startY: number; delta: number } | null>(null);
  const days = recordDays ?? new Set<string>();

  function closeModal() {
    setOpen(false);
    if (sheetRef.current) {
      sheetRef.current.classList.remove('dragging');
      sheetRef.current.style.transform = '';
    }
    sheetDrag.current = null;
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
    if (delta > 80) closeModal();
  }

  const chipLabel =
    !from && !to
      ? 'Tüm tarihler'
      : from && to && from !== to
        ? formatCalendarRange(from, to)
        : formatDayHeading(from || to);

  return (
    <>
      <div className="history-date-row">
        <button type="button" className="history-date-chip" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-expanded={open}>
          <span>{chipLabel}</span>
          <Icon name="down" small />
        </button>
        {from || to ? (
          <button className="textlink" type="button" onClick={() => onChange({ from: '', to: '' })}>
            Filtreyi temizle
          </button>
        ) : null}
      </div>

      {open ? (
        <div className="history-cal-overlay">
          <button className="scrim" type="button" aria-label="Kapat" onClick={closeModal} />
          <div
            ref={sheetRef}
            className="sheet history-cal-sheet"
            role="dialog"
            aria-label="Tarih filtrele"
            onPointerDown={onSheetPointerDown}
            onPointerMove={onSheetPointerMove}
            onPointerUp={onSheetPointerUp}
            onPointerCancel={onSheetPointerUp}
          >
            <div className="grabber" />
            <div className="sheet-head">
              <div className="sheet-title-row">
                <h2 className="h2" style={{ fontSize: 20 }}>
                  Tarih filtrele
                </h2>
                <button className="iconbtn plain" aria-label="Kapat" type="button" onClick={closeModal}>
                  <Icon name="close" />
                </button>
              </div>
            </div>
            <div className="sheet-body">
              <CalendarGrid from={from} to={to} onChange={onChange} recordDays={days} />
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}