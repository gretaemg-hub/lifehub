import { useEffect, useRef, useState } from 'react';
import { theme, headingFont, primaryButtonStyle, secondaryButtonStyle } from '../../theme';

const FRAME_SIZE = 260; // on-screen crop viewport, in css px (square)
const OUTPUT_SIZE = 480; // exported image size, in px (square)
const MIN_ZOOM = 1; // 1 = image's shorter side exactly fills the frame
const MAX_ZOOM = 4;

// A small, self-contained "move and scale" step between picking a photo
// and actually uploading it — drag to reposition, slider (or scroll) to
// zoom, same pattern as any normal profile-photo picker (Twitter,
// WhatsApp, etc.) so a photo that's the wrong shape or off-center isn't a
// dead end. Renders as a centered popup/modal, same overlay pattern as
// the calendar's add/edit-event popup. Exports a square JPEG blob — the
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
  const dragRef = useRef(null);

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

  function handlePointerDown(e) {
    if (!loaded) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { startX: e.clientX, startY: e.clientY, startPosX: pos.x, startPosY: pos.y };
  }
  function handlePointerMove(e) {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setPos(clamp(dragRef.current.startPosX + dx, dragRef.current.startPosY + dy, renderedW, renderedH));
  }
  function handlePointerUp(e) {
    dragRef.current = null;
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  }

  // Zooming re-centers on whatever point is currently under the frame's
  // middle, rather than the image's top-left corner, so a zoom tick feels
  // like it's zooming into what you're looking at instead of jumping.
  function setZoomAnchored(nextZoomRaw) {
    if (!loaded) return;
    const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, nextZoomRaw));
    const nextW = natural.w * baseScale * nextZoom;
    const nextH = natural.h * baseScale * nextZoom;
    const fx = (FRAME_SIZE / 2 - pos.x) / renderedW;
    const fy = (FRAME_SIZE / 2 - pos.y) / renderedH;
    setZoom(nextZoom);
    setPos(clamp(FRAME_SIZE / 2 - fx * nextW, FRAME_SIZE / 2 - fy * nextH, nextW, nextH));
  }

  function handleWheel(e) {
    if (!loaded) return;
    e.preventDefault();
    setZoomAnchored(zoom - e.deltaY * 0.0015);
  }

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
          Drag to reposition, use the slider (or scroll) to zoom.
        </p>

        <div
          className="lh-avatar-crop-frame"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onWheel={handleWheel}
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

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '16px 0 4px' }}>
          <span style={{ fontSize: 15, color: theme.inkSoft }}>−</span>
          <input
            type="range"
            min={MIN_ZOOM}
            max={MAX_ZOOM}
            step={0.01}
            value={zoom}
            disabled={!loaded}
            onChange={(e) => setZoomAnchored(parseFloat(e.target.value))}
            style={{ flex: 1 }}
          />
          <span style={{ fontSize: 15, color: theme.inkSoft }}>+</span>
        </div>

        {error && <p style={{ color: theme.danger, fontSize: 12, margin: '4px 0 0' }}>{error}</p>}

        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14 }}>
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
