import { useEffect, useRef, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';

export function PhotoViewer({ src, alt, onClose }: { src: string; alt: string; onClose: () => void }) {
  const imageRef = useRef<HTMLImageElement>(null);
  const transform = useRef({ zoom: 1, x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number; startX: number; startY: number } | null>(null);
  const paint = () => {
    const { zoom, x, y } = transform.current;
    if (imageRef.current) imageRef.current.style.transform = `translate(${x}px, ${y}px) scale(${zoom})`;
  };
  const zoomBy = (amount: number) => {
    const next = Math.min(3, Math.max(1, Math.round((transform.current.zoom + amount) * 10) / 10));
    transform.current.zoom = next;
    if (next === 1) {
      transform.current.x = 0;
      transform.current.y = 0;
    }
    paint();
  };
  useEffect(() => {
    const image = imageRef.current;
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      zoomBy(event.deltaY < 0 ? 0.2 : -0.2);
    };
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopImmediatePropagation();
        onClose();
      }
    };
    image?.addEventListener('wheel', wheel, { passive: false });
    window.addEventListener('keydown', keydown, true);
    return () => {
      image?.removeEventListener('wheel', wheel);
      window.removeEventListener('keydown', keydown, true);
    };
  }, [onClose]);
  const startDrag = (event: PointerEvent<HTMLImageElement>) => {
    if (transform.current.zoom <= 1) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { x: transform.current.x, y: transform.current.y, startX: event.clientX, startY: event.clientY };
  };
  return createPortal(
    <div className="detail-photo-viewer" role="dialog" aria-modal="true" aria-label="照片查看器" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <button className="detail-photo-viewer-close" type="button" aria-label="关闭照片" onClick={onClose}>×</button>
      <img ref={imageRef} src={src} alt={alt} draggable="false"
        onDoubleClick={() => zoomBy(transform.current.zoom === 1 ? 1 : -2)}
        onPointerDown={startDrag}
        onPointerMove={(event) => {
          if (!drag.current) return;
          transform.current.x = drag.current.x + event.clientX - drag.current.startX;
          transform.current.y = drag.current.y + event.clientY - drag.current.startY;
          paint();
        }}
        onPointerUp={() => { drag.current = null; }}
        onPointerCancel={() => { drag.current = null; }}
        onLostPointerCapture={() => { drag.current = null; }}
      />
    </div>,
    document.body,
  );
}
