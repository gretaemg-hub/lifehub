import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { getMonthCells, monthLabel, weekdayLabels, todayKey } from '../features/calendar/calendarUtils';
import { theme, headingFont, inputStyle } from '../theme';

// A themed replacement for <input type="date"> — the browser draws its
// native date picker however the OS/engine feels like (no CSS reaches
// it), which looks jarringly out of place next to this app's warm,
// card-based look. This renders a normal-looking field that, on click,
// drops a small calendar panel styled like everything else in the app
// (same month-grid shape/helpers as the Family Calendar, same
// card/border/shadow as every other popup) instead of handing off to
// the OS. Drop-in replacement: pass `value`/`onChange` with the same
// YYYY-MM-DD string shape a native date input uses, plus optional
// `min`/`max` (also YYYY-MM-DD) to restrict the pickable range.
export default function DatePicker({ value, onChange, min, max, placeholder = 'Select date', style, className }) {
  const [open, setOpen] = useState(false);
  const [viewDate, setViewDate] = useState(() => dateFromKey(value) || new Date());
  const [shift, setShift] = useState(0); // horizontal nudge (px) so the panel never spills off-screen
  const rootRef = useRef(null);
  const panelRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    function handlePointerDown(e) {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    }
    function handleKeyDown(e) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  // The panel is centered under the trigger by default, which reads
  // fine for most placements but can spill past the viewport edge for
  // a trigger that sits near the left or right edge (e.g. the "Start
  // date"/"End date" pair side-by-side in a narrow modal) — nudge it
  // back on-screen once, right after it opens and its real position is
  // known, rather than guessing a fixed offset that wouldn't fit every
  // layout.
  useLayoutEffect(() => {
    if (!open) {
      setShift(0);
      return;
    }
    const el = panelRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const margin = 8;
    let delta = 0;
    if (rect.left < margin) delta = margin - rect.left;
    else if (rect.right > window.innerWidth - margin) delta = window.innerWidth - margin - rect.right;
    if (delta) setShift(delta);
  }, [open]);

  function openPanel() {
    setViewDate(dateFromKey(value) || new Date());
    setOpen(true);
  }

  function toggle() {
    if (open) setOpen(false);
    else openPanel();
  }

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const cells = useMemo(() => getMonthCells(year, month), [year, month]);
  const today = todayKey();

  function isDisabled(dateKey) {
    if (min && dateKey < min) return true;
    if (max && dateKey > max) return true;
    return false;
  }

  function pick(dateKey) {
    if (isDisabled(dateKey)) return;
    onChange(dateKey);
    setOpen(false);
  }

  function shiftMonth(offset) {
    setViewDate(new Date(year, month + offset, 1));
  }

  function shiftYear(offset) {
    setViewDate(new Date(year + offset, month, 1));
  }

  const todayDisabled = isDisabled(today);

  return (
    <div
      ref={rootRef}
      role="button"
      tabIndex={0}
      aria-haspopup="dialog"
      aria-expanded={open}
      onClick={() => toggle()}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          toggle();
        }
      }}
      className={`lh-datepicker-trigger ${className || ''}`}
      style={{
        ...inputStyle,
        position: 'relative',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
        cursor: 'pointer',
        userSelect: 'none',
        ...style,
      }}
    >
      <span
        style={{
          color: value ? 'inherit' : theme.inkFaint,
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}
      >
        {value ? formatLong(value) : placeholder}
      </span>
      <span aria-hidden style={{ fontSize: 13, flexShrink: 0, opacity: 0.55 }}>
        📅
      </span>

      {open && (
        <div
          ref={panelRef}
          className="lh-datepicker-panel"
          role="dialog"
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
          style={{
            position: 'absolute',
            top: 'calc(100% + 6px)',
            left: '50%',
            transform: `translateX(calc(-50% + ${shift}px))`,
            width: 244,
            maxWidth: 'min(244px, calc(100vw - 32px))',
            background: theme.surface,
            border: `1px solid ${theme.line}`,
            borderRadius: 14,
            boxShadow: '0 12px 28px rgba(38, 49, 43, 0.22)',
            padding: 12,
            zIndex: 1001,
            cursor: 'default',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, gap: 2 }}>
            <button type="button" className="lh-dp-nav" onClick={() => shiftYear(-1)} aria-label="Previous year" style={navBtnStyle}>
              «
            </button>
            <button type="button" className="lh-dp-nav" onClick={() => shiftMonth(-1)} aria-label="Previous month" style={navBtnStyle}>
              ‹
            </button>
            <strong style={{ fontFamily: headingFont, fontSize: 13, color: theme.pineDark, flex: 1, textAlign: 'center' }}>
              {monthLabel(year, month)}
            </strong>
            <button type="button" className="lh-dp-nav" onClick={() => shiftMonth(1)} aria-label="Next month" style={navBtnStyle}>
              ›
            </button>
            <button type="button" className="lh-dp-nav" onClick={() => shiftYear(1)} aria-label="Next year" style={navBtnStyle}>
              »
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', marginBottom: 2 }}>
            {weekdayLabels().map((d) => (
              <div key={d} style={{ textAlign: 'center', fontSize: 10.5, fontWeight: 600, color: theme.inkSoft, padding: '2px 0' }}>
                {d[0]}
              </div>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', rowGap: 2 }}>
            {cells.map((cell) => {
              const selected = cell.dateKey === value;
              const isToday = cell.dateKey === today;
              const disabled = isDisabled(cell.dateKey);
              return (
                <div key={cell.dateKey} style={{ display: 'flex', justifyContent: 'center' }}>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => pick(cell.dateKey)}
                    className={disabled ? '' : 'lh-dp-day'}
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: '50%',
                      border: selected ? 'none' : isToday ? `1.5px solid ${theme.pine}` : '1.5px solid transparent',
                      background: selected ? theme.pine : 'transparent',
                      color: disabled
                        ? theme.inkFaint
                        : selected
                          ? 'white'
                          : isToday
                            ? theme.pineDark
                            : cell.inCurrentMonth
                              ? theme.ink
                              : theme.inkFaint,
                      fontWeight: selected || isToday ? 700 : 400,
                      fontSize: 12.5,
                      fontFamily: 'inherit',
                      cursor: disabled ? 'not-allowed' : 'pointer',
                      opacity: disabled ? 0.45 : 1,
                    }}
                  >
                    {cell.dayNumber}
                  </button>
                </div>
              );
            })}
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }}>
            <button
              type="button"
              disabled={todayDisabled}
              onClick={() => pick(today)}
              style={{
                background: 'none',
                border: 'none',
                color: todayDisabled ? theme.inkFaint : theme.pine,
                fontSize: 12,
                fontWeight: 600,
                cursor: todayDisabled ? 'not-allowed' : 'pointer',
                padding: '4px 6px',
              }}
            >
              Today
            </button>
          </div>
        </div>
      )}

      <style>{`
        .lh-dp-nav:hover { background: ${theme.surfaceMuted}; }
        .lh-dp-day:hover { background: ${theme.surfaceMuted} !important; }
      `}</style>
    </div>
  );
}

const navBtnStyle = {
  width: 22,
  height: 22,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  background: 'none',
  border: 'none',
  borderRadius: 6,
  color: theme.pine,
  fontSize: 12,
  cursor: 'pointer',
  flexShrink: 0,
};

function dateFromKey(dateKey) {
  if (!dateKey) return null;
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

function formatLong(dateKey) {
  const date = dateFromKey(dateKey);
  if (!date) return dateKey;
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}
