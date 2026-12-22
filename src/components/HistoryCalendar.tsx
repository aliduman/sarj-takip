import { useMemo, useState } from 'react';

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
};

export function HistoryCalendar({ from, to, onChange }: Props) {
  const initial = from ? parseYmd(from) : (() => {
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
      : `${from} – ${to}`;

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
              {cell.day}
            </button>
          ) : (
            <span key={cell.key} />
          ),
        )}
      </div>
      <div className="history-cal-actions">
        <span className="history-cal-hint">{hint}</span>
        {from || to ? (
          <button className="textlink" type="button" onClick={() => onChange({ from: '', to: '' })}>
            Filtreyi temizle
          </button>
        ) : null}
      </div>
    </div>
  );
}
