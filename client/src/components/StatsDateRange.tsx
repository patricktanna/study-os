import { useEffect, useRef, useState } from 'react';
import Icon from './Icon.tsx';

export type StatsRangeProps = {
  start: string;
  end: string;
  today: string;
  windowMode: '24h' | null;
  onSelectRange: (start: string, end: string) => void;
  onSelectLast24h: () => void;
};

const monthOf = (date: string) => date.slice(0, 7) + '-01';
const shiftDays = (dateStr: string, delta: number) =>
  new Date(Date.parse(dateStr + 'T12:00:00Z') + delta * 86400000).toISOString().slice(0, 10);
const daysBetween = (a: string, b: string) =>
  Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86400000);

function formatShortDate(dateStr: string, withYear = true) {
  const d = new Date(dateStr + 'T12:00:00Z');
  return d.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    ...(withYear ? { year: 'numeric' } : {}),
    timeZone: 'UTC',
  });
}

function formatTriggerLabel(start: string, end: string, today: string, windowMode: '24h' | null) {
  if (windowMode === '24h') return 'Last 24 hours';
  if (start === end) {
    return start === today ? `Today · ${formatShortDate(today)}` : formatShortDate(start);
  }
  const sameYear = start.slice(0, 4) === end.slice(0, 4);
  return `${formatShortDate(start, !sameYear)} – ${formatShortDate(end, true)}`;
}

export default function StatsDateRange({
  start,
  end,
  today,
  windowMode,
  onSelectRange,
  onSelectLast24h,
}: StatsRangeProps) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onDown = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown);
    };
  }, [open]);

  const spanDays = daysBetween(start, end) + 1;
  const activePreset =
    windowMode === '24h'
      ? '24h'
      : end === today && [1, 7, 30, 90].includes(spanDays)
        ? String(spanDays)
        : 'custom';

  const applyDays = (days: number) => {
    onSelectRange(shiftDays(today, -(days - 1)), today);
    setOpen(false);
  };

  const applyLast24h = () => {
    onSelectLast24h();
    setOpen(false);
  };

  const handleStart = (v: string) => {
    let nextEnd = end;
    if (v > nextEnd) nextEnd = v;
    if (daysBetween(v, nextEnd) > 89) nextEnd = shiftDays(v, 89);
    if (nextEnd > today) nextEnd = today;
    onSelectRange(v, nextEnd);
  };

  const handleEnd = (v: string) => {
    let nextStart = start;
    if (v < nextStart) nextStart = v;
    if (daysBetween(nextStart, v) > 89) nextStart = shiftDays(v, -89);
    onSelectRange(nextStart, v);
  };

  return (
    <div ref={box} className="stats-date-field">
      <span className="stats-field-label" id="stats-date-label">Date range</span>
      <button
        type="button"
        className="stats-date-trigger"
        aria-labelledby="stats-date-label"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <Icon name="calendar" size={16} />
        <span className="stats-date-trigger-text">{formatTriggerLabel(start, end, today, windowMode)}</span>
        <span className="stats-date-caret" aria-hidden="true">{open ? '▴' : '▾'}</span>
      </button>

      {open && (
        <div className="stats-date-popover" role="dialog" aria-label="Choose date range">
          <div className="stats-quick-ranges" role="group" aria-label="Quick select time ranges">
            <button
              type="button"
              data-active={activePreset === '24h'}
              onClick={applyLast24h}
            >
              Last 24 hours
            </button>
            {[
              [1, 'Today'],
              [7, 'Last 7 days'],
              [30, 'Last 30 days'],
              [90, 'Last 90 days'],
            ].map(([days, label]) => (
              <button
                key={String(days)}
                type="button"
                data-active={activePreset === String(days)}
                onClick={() => applyDays(Number(days))}
              >
                {String(label)}
              </button>
            ))}
          </div>

          <div className="stats-calendars">
            <Calendar
              key={'start' + start.slice(0, 7)}
              title="Start date"
              selected={start}
              start={start}
              end={end}
              today={today}
              onSelect={handleStart}
            />
            <Calendar
              key={'end' + end.slice(0, 7)}
              title="End date"
              selected={end}
              start={start}
              end={end}
              today={today}
              onSelect={handleEnd}
            />
          </div>

          <div className="stats-popover-footer">
            <span>Inclusive dates · up to 90 days · weeks start Monday</span>
            <button type="button" className="stats-popover-done" onClick={() => setOpen(false)}>Done</button>
          </div>
        </div>
      )}
    </div>
  );
}

function Calendar({
  title,
  selected,
  start,
  end,
  today,
  onSelect,
}: {
  title: string;
  selected: string;
  start: string;
  end: string;
  today: string;
  onSelect: (v: string) => void;
}) {
  const [month, setMonth] = useState(monthOf(selected || today));
  const date = new Date(month + 'T12:00:00Z');
  const shift = (n: number) => {
    const d = new Date(date);
    d.setUTCMonth(d.getUTCMonth() + n);
    setMonth(d.toISOString().slice(0, 10));
  };
  const leading = (date.getUTCDay() + 6) % 7;
  const count = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  return (
    <section aria-label={title + ' calendar'}>
      <p className="stats-eyebrow">{title}</p>
      <div className="stats-calendar-heading">
        <button type="button" aria-label={title + ': previous month'} onClick={() => shift(-1)}>‹</button>
        <strong>{date.toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })}</strong>
        <button type="button" aria-label={title + ': next month'} onClick={() => shift(1)} disabled={month >= monthOf(today)}>›</button>
      </div>
      <div className="stats-calendar-grid">
        {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => <span key={d}>{d}</span>)}
        {Array.from({ length: leading }, (_, i) => <span key={'blank' + i} />)}
        {Array.from({ length: count }, (_, i) => {
          const day = month.slice(0, 8) + String(i + 1).padStart(2, '0');
          return (
            <button
              key={day}
              type="button"
              aria-label={`${title}: ${day}`}
              aria-pressed={day === selected}
              disabled={day > today}
              data-selected={day === selected}
              data-range={day >= start && day <= end}
              onClick={() => onSelect(day)}
            >
              {i + 1}
            </button>
          );
        })}
      </div>
    </section>
  );
}
