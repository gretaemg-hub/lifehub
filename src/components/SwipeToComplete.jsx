import { useRef, useState } from 'react';
import { theme } from '../theme';

// Swipe-left-to-complete, the WhatsApp-archive gesture — drag a list
// row left far enough and it slides away and fires `onComplete`;
// let go before the threshold and it snaps back. Built once here so
// Household Tasks, Homework, and the Shopping List can all share the
// exact same feel instead of three near-identical reimplementations.
//
// Renders the `<li>` itself (every call site uses this inside a plain
// `<ul>`), with the row's own visual style passed in as `rowStyle` —
// the swipeable content sits in its own solid-background layer on top
// of a green "reveal" layer, and `overflow: hidden` on the `<li>`
// keeps the reveal clipped to that one row without needing rounded
// corners or gaps the surrounding lists don't otherwise have.
//
// Pointer Events (not touch-only) so a mouse/trackpad drag works too
// — useful on desktop and is what makes this testable without a real
// touchscreen. `touchAction: 'pan-y'` on the draggable layer is what
// lets an actual vertical scroll gesture pass straight through to the
// page instead of being captured as a failed horizontal swipe.
const THRESHOLD = 84; // px of leftward drag that counts as "swiped away"
const MAX_DRAG = 160;

export default function SwipeToComplete({ onComplete, rowStyle, completeLabel = '✓ Done', disabled, children }) {
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [completing, setCompleting] = useState(false);
  const startRef = useRef(null);
  const draggedRef = useRef(false);

  function handlePointerDown(e) {
    if (disabled || completing) return;
    // Clicking an actual control inside the row (checkbox, a button,
    // the date picker) should behave normally — only a drag starting
    // on otherwise-plain row space should be hijacked as a swipe.
    if (e.target.closest('button, a, input, select, textarea, [role="button"]')) return;
    startRef.current = { x: e.clientX, y: e.clientY };
    draggedRef.current = false;
    setDragging(true);
    e.currentTarget.setPointerCapture?.(e.pointerId);
  }

  function handlePointerMove(e) {
    if (!dragging || !startRef.current) return;
    const dx = e.clientX - startRef.current.x;
    const dy = e.clientY - startRef.current.y;
    // A drag that's mostly vertical (or hasn't moved far yet) is
    // probably a scroll attempt, not a swipe — don't fight it.
    if (Math.abs(dy) > Math.abs(dx) && Math.abs(dx) < 12) return;
    draggedRef.current = true;
    // Only leftward movement reveals the complete action; dragging
    // right just has no effect rather than revealing nothing useful.
    setDragX(Math.max(-MAX_DRAG, Math.min(0, dx)));
  }

  function handlePointerUp() {
    if (!dragging) return;
    setDragging(false);
    if (Math.abs(dragX) >= THRESHOLD) {
      setCompleting(true);
      setDragX(-MAX_DRAG);
      // Let the slide-away animation actually play before handing off
      // to the parent, which typically removes/re-files the row —
      // firing onComplete instantly would cut the motion short.
      setTimeout(() => onComplete?.(), 160);
    } else {
      setDragX(0);
    }
  }

  return (
    <li style={{ position: 'relative', overflow: 'hidden' }}>
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'flex-end',
          padding: '0 20px',
          background: theme.success,
          color: 'white',
          fontWeight: 700,
          fontSize: 13,
          opacity: dragX === 0 ? 0 : Math.min(1, Math.abs(dragX) / THRESHOLD),
        }}
      >
        {completeLabel}
      </div>
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        style={{
          ...rowStyle,
          position: 'relative',
          background: rowStyle?.background ?? theme.surface,
          transform: `translateX(${dragX}px)`,
          transition: dragging ? 'none' : 'transform 0.18s ease',
          touchAction: 'pan-y',
          cursor: disabled ? 'default' : 'grab',
        }}
      >
        {children}
      </div>
    </li>
  );
}
