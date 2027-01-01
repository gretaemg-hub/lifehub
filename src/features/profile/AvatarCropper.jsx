import { useEffect, useRef, useState } from 'react';
import { theme, headingFont, primaryButtonStyle, secondaryButtonStyle } from '../../theme';

const FRAME_SIZE = 260; // on-screen crop viewport, in css px (square)
const OUTPUT_SIZE = 480; // exported image size, in px (square)
const MIN_ZOOM = 1; // 1 = image's shorter side exactly fills the frame
const MAX_ZOOM = 4;

// A small, self-contained "move and scale" step between picking a photo
// and actually uploading it — drag with one finger to reposition, pinch
// with two to zoom (mouse users get a scroll/trackpad-pinch equivalent),
// same gesture set as any normal profile-photo picker (Twitter, WhatsApp,
// etc.) so a photo that's the wrong shape or off-center isn't a dead end.
// Renders as a centered popup/modal, same overlay pattern as the
// calendar's add/edit-event popup. Exports a square JPEG blob — the
// app's <Avatar> already clips whatever URL it's given to a circle, so a
// square crop of exactly what's inside the on-screen circular guide is
// all that's needed here.
export default function AvatarCropper({ file, busy, onCancel, onSave }) {
  const [objectUrl, setObjectUrl] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [natural, setNatural] = useState({ w: 0, h: 0 });
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 }); // image's top-left, frame-relative px
  const [error, setError] = useState('');

  const imgRef = useRef(null);
  const frameRef = useRef(null);
  // Every pointer currently down on the frame, keyed by pointerId, in
  // client (viewport) coordinates — lets us tell a one-finger drag from a
  // two-finger pinch and follow either as fingers are added/lifted.
  const pointersRef = useRef(new Map());
  // The gesture in progress, derived from how many pointers are down:
  // { type: 'pan', startX, startY, startPosX, startPosY } for one finger,
  // { type: 'pinch', lastDist } for two (lastDist updates every move so
  // each tick only has to reason about the *change* in finger spacing).
  const gestureRef = useRef(null);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    setObjectUrl(url);
    setLoaded(false);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const baseScale = loaded ? FRAME_SIZE / Math.min(natural.w, natural.h) : 1;
  const renderedW = natural.w * baseScale * zoom;
  const renderedH = natural.h * baseScale * zoom;

  function clamp(x, y, w, h) {
    const minX = Math.min(0, FRAME_SIZE - w);
    const minY = Math.min(0, FRAME_SIZE - h);
    return { x: Math.max(minX, Math.min(0, x)), y: Math.max(minY, Math.min(0, y)) };
  }

  function handleImgLoad() {
    const w = imgRef.current.naturalWidth;
    const h = imgRef.current.naturalHeight;
    const scale = FRAME_SIZE / Math.min(w, h);
    setNatural({ w, h });
    setZoom(1);
    setPos({ x: (FRAME_SIZE - w * scale) / 2, y: (FRAME_SIZE - h * scale) / 2 });
    setLoaded(true);
  }

  // Re-derive the active gesture from however many pointers are down right
  // now — called after every pointer add/remove so lifting one finger
  // during a pinch smoothly drops back to a one-finger drag instead of
  // just stopping.
  function recomputeGesture() {
    const pts = Array.from(pointersRef.current.values());
    if (pts.length === 1) {
      gestureRef.current = { type: 'pan', startX: pts[0].x, startY: pts[0].y, startPosX: pos.x, startPosY: pos.y };
    } else if (pts.length === 2) {
      gestureRef.current = { type: 'pinch', lastDist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) };
    } else {
      gestureRef.current = null;
    }
  }

  // Zooms while keeping whatever point is under (anchorX, anchorY) —
  // frame-relative px — fixed in place, so zooming in on an eye (via
  // pinch midpoint, scroll position, or anything else) zooms into that
  // eye instead of recentering on the image.
  function zoomAroundPoint(nextZoomRaw, anchorX, anchorY) {
    if (!loaded) return;
    const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, nextZoomRaw));
    const nextW = natural.w * baseScale * nextZoom;
    const nextH = natural.h * baseScale * nextZoom;
    const fx = (anchorX - pos.x) / renderedW;
    const fy = (anchorY - pos.y) / renderedH;
    setZoom(nextZoom);
    setPos(clamp(anchorX - fx * nextW, anchorY - fy * nextH, nextW, nextH));
  }

  function handlePointerDown(e) {
    if (!loaded) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Some environments (and synthetic/automated pointer events) don't
      // back a pointerId with a real capturable pointer — harmless to
      // skip capture there, we still track it via pointersRef below.
    }
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    recomputeGesture();
  }

  function handlePointerMove(e) {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const gesture = gestureRef.current;
    if (!gesture) return;

    if (gesture.type === 'pan' && pointersRef.current.size === 1) {
      const dx = e.clientX - gesture.startX;
      const dy = e.clientY - gesture.startY;
      setPos(clamp(gesture.startPosX + dx, gesture.startPosY + dy, renderedW, renderedH));
    } else if (gesture.type === 'pinch' && pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (gesture.lastDist > 0) {
        const rect = frameRef.current.getBoundingClientRect();
        const midX = (pts[0].x + pts[1].x) / 2 - rect.left;
        const midY = (pts[0].y + pts[1].y) / 2 - rect.top;
        zoomAroundPoint(zoom * (dist / gesture.lastDist), midX, midY);
      }
      gesture.lastDist = dist;
    }
  }

  function handlePointerUp(e) {
    pointersRef.current.delete(e.pointerId);
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    recomputeGesture();
  }

  // Desktop equivalent of pinch: a mouse wheel, or a trackpad pinch
  // (Chrome/Safari send those as wheel events too), zooms anchored at the
  // cursor instead of the frame's middle. Bound as a native listener
  // (rather than React's onWheel) because React attaches wheel handlers
  // passively by default — e.preventDefault() there would silently fail
  // to stop the page scrolling behind the modal while zooming.
  useEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    function onWheel(e) {
      if (!loaded) return;
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      zoomAroundPoint(zoom - e.deltaY * 0.0015, e.clientX - rect.left, e.clientY - rect.top);
    }
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- zoomAroundPoint is a fresh closure every render over these same values; listing it too would be redundant.
  }, [loaded, zoom, pos, natural, baseScale]);

  function handleSave() {
    if (!loaded) return;
    const zoomScale = baseScale * zoom;
    const srcX = -pos.x / zoomScale;
    const srcY = -pos.y / zoomScale;
    const srcSize = FRAME_SIZE / zoomScale;

    const canvas = document.createElement('canvas');
    canvas.width = OUTPUT_SIZE;
    canvas.height = OUTPUT_SIZE;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(imgRef.current, srcX, srcY, srcSize, srcSize, 0, 0, OUTPUT_SIZE, OUTPUT_SIZE);

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setError("Couldn't process that image.");
          return;
        }
        onSave(new File([blob], 'avatar.jpg', { type: 'image/jpeg' }));
      },
      'image/jpeg',
      0.92
    );
  }

  return (
    <div
      className="lh-avatar-crop-overlay"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div className="lh-avatar-crop-modal">
        <h3 style={{ fontFamily: headingFont, margin: '0 0 2px', fontSize: 17, color: theme.ink }}>
          Move and scale your photo
        </h3>
        <p style={{ margin: '0 0 14px', fontSize: 13, color: theme.inkSoft }}>
          Drag to reposition, pinch (or scroll) to zoom.
        </p>

        <div
          ref={frameRef}
          className="lh-avatar-crop-frame"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        >
          {objectUrl && (
            <img
              ref={imgRef}
              src={objectUrl}
              alt=""
              draggable={false}
              onLoad={handleImgLoad}
              style={{
                position: 'absolute',
                left: loaded ? pos.x : 0,
                top: loaded ? pos.y : 0,
                width: loaded ? renderedW : 'auto',
                height: loaded ? renderedH : 'auto',
                maxWidth: 'none',
                opacity: loaded ? 1 : 0,
                userSelect: 'none',
                pointerEvents: 'none',
              }}
            />
          )}
          {!loaded && !error && (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 13,
                color: theme.inkSoft,
              }}
            >
              Loading…
            </div>
          )}
          <div className="lh-avatar-crop-ring" />
        </div>

        {error && <p style={{ color: theme.danger, fontSize: 12, margin: '10px 0 0' }}>{error}</p>}

        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 16 }}>
          <button type="button" onClick={onCancel} style={{ ...secondaryButtonStyle, padding: '9px 16px', fontSize: 13 }}>
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={busy || !loaded}
            style={{ ...primaryButtonStyle, padding: '9px 16px', fontSize: 13 }}
          >
            {busy ? 'Saving…' : 'Save photo'}
          </button>
        </div>
      </div>

      <style>{`
        .lh-avatar-crop-overlay {
          position: fixed;
          inset: 0;
          background: rgba(38, 49, 43, 0.45);
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 20px;
          z-index: 1000;
        }
        .lh-avatar-crop-modal {
          width: 100%;
          max-width: 340px;
          max-height: calc(100vh - 40px);
          overflow-y: auto;
          background: ${theme.surface};
          border: 1px solid ${theme.line};
          border-radius: 16px;
          box-shadow: 0 12px 32px rgba(38, 49, 43, 0.25);
          padding: 18px;
        }
        .lh-avatar-crop-frame {
          position: relative;
          width: ${FRAME_SIZE}px;
          height: ${FRAME_SIZE}px;
          margin: 0 auto;
          border-radius: 12px;
          overflow: hidden;
          background: ${theme.surfaceMuted};
          cursor: grab;
          touch-action: none;
        }
        .lh-avatar-crop-frame:active { cursor: grabbing; }
        .lh-avatar-crop-ring {
          position: absolute;
          inset: 0;
          border-radius: 50%;
          box-shadow: 0 0 0 999px rgba(255, 255, 255, 0.55);
          pointer-events: none;
        }
        @media (max-width: 480px) {
          .lh-avatar-crop-overlay { padding: 12px; align-items: flex-end; }
          .lh-avatar-crop-modal { max-height: calc(100vh - 24px); }
        }
      `}</style>
    </div>
  );
}
