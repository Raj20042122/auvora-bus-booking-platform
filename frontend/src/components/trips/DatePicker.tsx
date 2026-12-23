import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { formatDate, localDate } from '../../utils/dates';

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function toIsoDate(year: number, monthIndex: number, day: number) {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function parseIso(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  return { year: Number(match[1]), month: Number(match[2]) - 1, day: Number(match[3]) };
}

type Props = {
  id: string;
  value: string;
  minDate?: string;
  disabled?: boolean;
  error?: boolean;
  onChange: (value: string) => void;
  onBlur: () => void;
};

export function DatePicker({ id, value, minDate, disabled, error, onChange, onBlur }: Props) {
  const today = localDate();
  const tomorrow = localDate(1);
  const minimum = minDate || today;
  const parsedMin = parseIso(minimum) ?? parseIso(today)!;
  const parsedValue = parseIso(value) ?? parsedMin;

  const [open, setOpen] = useState(false);
  const [view, setView] = useState({ year: parsedValue.year, month: parsedValue.month });
  const [above, setAbove] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (open) {
      const target = parseIso(value) ?? parsedMin;
      setView({ year: target.year, month: target.month });
    }
  }, [open, value]);

  useLayoutEffect(() => {
    if (!open) return;
    const updatePlacement = () => {
      const rect = trigger.current?.getBoundingClientRect();
      if (!rect) return;
      const spaceBelow = Math.max(0, window.innerHeight - rect.bottom - 14);
      const spaceAbove = Math.max(0, rect.top - 14);
      setAbove(spaceBelow < 340 && spaceAbove > spaceBelow);
    };
    updatePlacement();
    window.addEventListener('resize', updatePlacement);
    window.addEventListener('scroll', updatePlacement, true);
    return () => {
      window.removeEventListener('resize', updatePlacement);
      window.removeEventListener('scroll', updatePlacement, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) {
        setOpen(false);
        onBlur();
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
        onBlur();
        trigger.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, onBlur]);

  const canGoPrev = view.year > parsedMin.year || (view.year === parsedMin.year && view.month > parsedMin.month);

  const cells = useMemo(() => {
    const firstDay = new Date(view.year, view.month, 1).getDay();
    const daysInMonth = new Date(view.year, view.month + 1, 0).getDate();
    const daysInPrev = new Date(view.year, view.month, 0).getDate();
    const result: { iso: string; day: number; inMonth: boolean; disabled: boolean }[] = [];

    for (let i = firstDay - 1; i >= 0; i -= 1) {
      const prevDate = new Date(view.year, view.month - 1, daysInPrev - i);
      const iso = toIsoDate(prevDate.getFullYear(), prevDate.getMonth(), prevDate.getDate());
      result.push({ iso, day: prevDate.getDate(), inMonth: false, disabled: iso < minimum });
    }
    for (let day = 1; day <= daysInMonth; day += 1) {
      const iso = toIsoDate(view.year, view.month, day);
      result.push({ iso, day, inMonth: true, disabled: iso < minimum });
    }
    const trailing = (7 - (result.length % 7)) % 7;
    for (let day = 1; day <= trailing; day += 1) {
      const nextDate = new Date(view.year, view.month + 1, day);
      const iso = toIsoDate(nextDate.getFullYear(), nextDate.getMonth(), nextDate.getDate());
      result.push({ iso, day: nextDate.getDate(), inMonth: false, disabled: iso < minimum });
    }
    return result;
  }, [view.year, view.month, minimum]);

  function selectDate(iso: string) {
    onChange(iso);
    onBlur();
    setOpen(false);
    trigger.current?.focus();
  }

  function shiftMonth(delta: number) {
    const next = new Date(view.year, view.month + delta, 1);
    setView({ year: next.getFullYear(), month: next.getMonth() });
  }

  const badge = value === today ? 'Today' : value === tomorrow ? 'Tomorrow' : '';
  const displayLabel = value
    ? formatDate(value, { day: 'numeric', month: 'short', year: 'numeric' })
    : 'Choose date';

  return <div ref={root} className="date-picker">
    <button
      ref={trigger}
      id={id}
      type="button"
      className="field-control date-picker-trigger"
      disabled={disabled}
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-invalid={error || undefined}
      onClick={() => {
        if (open) { setOpen(false); onBlur(); }
        else setOpen(true);
      }}
    >
      <span className="date-picker-value">
        <strong>{displayLabel}</strong>
        {badge && <span className="date-picker-badge">{badge}</span>}
      </span>
      <CalendarDays size={17} aria-hidden="true" />
    </button>

    {open && (
      <div className={`date-picker-popup ${above ? 'is-above' : ''}`} role="dialog" aria-label="Choose travel date">
        <div className="date-picker-header">
          <button
            type="button"
            className="date-picker-nav"
            aria-label="Previous month"
            disabled={!canGoPrev}
            onClick={() => shiftMonth(-1)}
          >
            <ChevronLeft size={16} />
          </button>
          <p className="date-picker-month">{MONTHS[view.month]} {view.year}</p>
          <button
            type="button"
            className="date-picker-nav"
            aria-label="Next month"
            onClick={() => shiftMonth(1)}
          >
            <ChevronRight size={16} />
          </button>
        </div>

        <div className="date-picker-weekdays" aria-hidden="true">
          {WEEKDAYS.map((day) => <span key={day}>{day}</span>)}
        </div>

        <div className="date-picker-grid" role="grid" aria-label={`${MONTHS[view.month]} ${view.year}`}>
          {cells.map((cell) => {
            const isSelected = cell.iso === value;
            const isToday = cell.iso === today;
            return (
              <button
                key={cell.iso}
                type="button"
                disabled={cell.disabled}
                aria-label={formatDate(cell.iso, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
                aria-pressed={isSelected}
                onClick={() => selectDate(cell.iso)}
                className={`date-picker-day${cell.inMonth ? '' : ' is-outside'}${isToday ? ' is-today' : ''}${isSelected ? ' is-selected' : ''}`}
              >
                {cell.day}
              </button>
            );
          })}
        </div>

        <div className="date-picker-footer">
          <button
            type="button"
            className={`date-picker-quick${value === today ? ' is-active' : ''}`}
            disabled={today < minimum}
            onClick={() => selectDate(today)}
          >
            Today
          </button>
          <button
            type="button"
            className={`date-picker-quick${value === tomorrow ? ' is-active' : ''}`}
            disabled={tomorrow < minimum}
            onClick={() => selectDate(tomorrow)}
          >
            Tomorrow
          </button>
        </div>
      </div>
    )}
  </div>;
}
