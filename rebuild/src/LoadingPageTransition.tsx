import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import './loading-page-transition.css';

const SHEET_IMAGE = '/assets/loading-calendar-page.png';
const WINDOWED_IMAGE = '/assets/loading-calendar-windowed.png';
const FLIP_DURATION = 1280;

type LoadingPageTransitionProps = {
  ready: boolean;
  reverse?: boolean;
  children?: ReactNode;
  onComplete?: () => void;
};

function prefersReducedMotion() {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

/**
 * Shows the watercolor calendar page while the workspace loads, then folds the
 * bottom edge toward the viewer and carries the sheet over the top edge.
 * Drawing the sheet row by row keeps the free edge curved instead of making it
 * look like a flat card rotating in 3D.
 */
export function LoadingPageTransition({ ready, reverse = false, children, onComplete }: LoadingPageTransitionProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const frameRef = useRef<number | null>(null);
  const completedRef = useRef(false);
  const [fullscreen, setFullscreen] = useState(() => window.matchMedia('(display-mode: fullscreen)').matches || !!document.fullscreenElement);
  const [imageReady, setImageReady] = useState(false);
  const [flipping, setFlipping] = useState(false);
  const [returning, setReturning] = useState(reverse);
  const [statusExpanded, setStatusExpanded] = useState(() => ready && reverse);
  const [complete, setComplete] = useState(false);

  const finish = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    setComplete(true);
    onComplete?.();
  };

  useEffect(() => {
    const mode = window.matchMedia('(display-mode: fullscreen)');
    const syncMode = () => setFullscreen(mode.matches || !!document.fullscreenElement);
    syncMode();
    mode.addEventListener('change', syncMode);
    document.addEventListener('fullscreenchange', syncMode);
    return () => {
      mode.removeEventListener('change', syncMode);
      document.removeEventListener('fullscreenchange', syncMode);
    };
  }, []);

  useEffect(() => {
    if (!ready) {
      setStatusExpanded(false);
      return;
    }

    if (reverse || prefersReducedMotion()) {
      setStatusExpanded(true);
      return;
    }

    // Paint the spinning state first so a ready-on-mount page can visibly
    // expand from its circle instead of mounting directly as a long button.
    setStatusExpanded(false);
    const timer = window.setTimeout(() => setStatusExpanded(true), 100);
    return () => window.clearTimeout(timer);
  }, [ready, reverse]);

  useLayoutEffect(() => {
    const image = imageRef.current;
    setImageReady(!!image?.complete && image.naturalWidth > 0);
  }, [fullscreen]);

  useLayoutEffect(() => {
    if (!ready || (!flipping && !returning) || !imageReady || complete) return;
    const endAnimation = () => {
      if (returning) setReturning(false);
      else finish();
    };
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    const image = imageRef.current;
    const ctx = canvas?.getContext('2d');
    const sheet = document.createElement('canvas');
    const surface = sheet.getContext('2d');
    if (prefersReducedMotion() || !stage || !canvas || !image?.naturalWidth || !ctx || !surface) return endAnimation();

    // Snapshot the complete fitted illustration, including the window margins.
    const bounds = stage.getBoundingClientRect();
    const art = image.getBoundingClientRect();
    const w = canvas.width = sheet.width = stage.clientWidth * 2;
    const h = canvas.height = sheet.height = stage.clientHeight * 2;
    surface.fillStyle = '#d9f0f0';
    surface.fillRect(0, 0, w, h);
    surface.drawImage(image, (art.left - bounds.left) * 2, (art.top - bounds.top) * 2, art.width * 2, art.height * 2);

    // Scheme 04 in entry-transition-selection.html, at its original speed.
    const start = performance.now();
    const draw = (now: number) => {
      const elapsed = Math.min(1, Math.max(0, (now - start) / FLIP_DURATION));
      const t = returning ? 1 - elapsed : elapsed;
      if (elapsed === 1) {
        // Keep an opaque final frame until React reveals the static illustration.
        // Clearing first would expose the workspace before that commit.
        if (returning) ctx.drawImage(sheet, 0, 0);
        return endAnimation();
      }
      ctx.clearRect(0, 0, w, h);
      // Integrate the sheet from its fixed top. Positive depth comes toward the viewer.
      const p = t * t * (3 - 2 * t);
      const bend = 1 - Math.pow(1 - p, 4);
      const rows = [];
      let y = 0, z = 0, bottom = 0;
      for (let i = 0; i < h; i++) {
        const u = (i + .5) / h;
        const angle = Math.min(2.95, 1.59 * p * p + 2.85 * bend * u ** 1.65);
        y += Math.cos(angle);
        z += Math.sin(angle);
        const scale = 1 / (1 - .39 * z / h);
        const edge = (y - .46 * h) * scale + .46 * h;
        if (edge > bottom) {
          rows.push({ i, scale, edge, top: bottom });
          bottom = edge;
        }
      }
      const lift = Math.min(1, (h - bottom) / (.08 * h), bottom / (.12 * h));
      const cast = ctx.createLinearGradient(0, bottom, 0, bottom + .16 * h);
      cast.addColorStop(0, `rgba(38,48,53,${.28 * Math.max(0, lift)})`);
      cast.addColorStop(1, 'transparent');
      ctx.fillStyle = cast;
      ctx.fillRect(0, bottom, w, .16 * h);
      for (const row of rows) {
        ctx.drawImage(sheet, 0, row.i, w, 1,
          w * (1 - row.scale) / 2, row.top, w * row.scale, row.edge - row.top + .8);
      }
      const light = ctx.createLinearGradient(0, 0, 0, bottom);
      light.addColorStop(0, 'rgba(255,255,245,.07)');
      light.addColorStop(.68, `rgba(255,255,240,${.07 + .15 * bend})`);
      light.addColorStop(1, `rgba(53,69,80,${.34 * bend})`);
      ctx.fillStyle = light;
      ctx.fillRect(0, 0, w, bottom);
      // The free edge bends back across the illustration, right corner leading.
      const back = bottom - ((y - .46 * h) / (1 - .39 * z / h) + .46 * h);
      if (back > .1 && bottom > 0) {
        const arc = Math.min(back * .55, h * .085);
        ctx.save();
        ctx.translate(0, bottom);
        ctx.beginPath();
        ctx.moveTo(-1, -back + arc * .25);
        ctx.quadraticCurveTo(w * .55, -back + arc, w + 1, -back - arc);
        ctx.lineTo(w + 1, .5);
        ctx.lineTo(-1, .5);
        ctx.closePath();
        const paper = ctx.createLinearGradient(0, 0, 0, -Math.min(back, .25 * h));
        paper.addColorStop(0, '#a7ada9');
        paper.addColorStop(.12, '#dedbd0');
        paper.addColorStop(.5, '#fffef6');
        paper.addColorStop(1, '#f6f2e7');
        ctx.fillStyle = paper;
        ctx.shadowColor = '#21384855';
        ctx.shadowBlur = h * .032;
        ctx.shadowOffsetY = -h * .012;
        ctx.fill();
        ctx.restore();
      }
      frameRef.current = requestAnimationFrame(draw);
    };
    draw(start);
    return () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    };
  }, [complete, flipping, returning, imageReady, ready]);

  return (
    <div ref={stageRef} className={`loading-page-transition${statusExpanded ? ' is-ready' : ''}${complete ? ' is-complete' : ''}`} aria-busy={!ready}>
      <div className="loading-page-transition-content">{children}</div>
      {!complete && (
        <div className={`loading-page-transition-sheet${flipping || returning ? ' is-flipping' : ''}`}>
          <div className={`loading-page-transition-art${fullscreen ? ' is-fullscreen' : ''}`}>
            <picture className="loading-page-transition-picture">
              <img
                ref={imageRef}
                className="loading-page-transition-image"
                src={fullscreen ? SHEET_IMAGE : WINDOWED_IMAGE}
                alt=""
                aria-hidden="true"
                onLoad={() => setImageReady(true)}
              />
            </picture>
            <div className="loading-page-transition-layout">
              <div className="loading-page-transition-copy">
                <div className="loading-page-transition-title-lockup">
                  <img className="loading-page-transition-brand" src="/assets/brand-mark-warm-v1.png" alt="" />
                  <p className="loading-page-transition-title">留一页给我们</p>
                </div>
                <button
                  className="loading-page-transition-status"
                  type="button"
                  disabled={!statusExpanded || !imageReady || flipping || returning}
                  aria-label={statusExpanded ? '共享空间已加载完成，点击进入' : '共享空间正在加载'}
                  onClick={() => setFlipping(true)}
                >
                  <span className="loading-page-transition-mark" aria-hidden="true">
                    <span className="loading-page-transition-spinner" />
                    <span className="loading-page-transition-check" />
                  </span>
                  <span className="loading-page-transition-label" aria-live="polite">
                    {statusExpanded ? 'LOADING COMPLETE' : 'LOADING'}
                  </span>
                  <svg className="loading-page-transition-arrow" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                    <path d="M2 8h11m-5-5 5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
              </div>
            </div>
          </div>
          <canvas ref={canvasRef} className="loading-page-transition-canvas" hidden={!flipping && !returning} aria-hidden="true" />
        </div>
      )}
      <span className="visually-hidden" role="status">{ready ? '共享空间已准备好' : '正在载入共享空间'}</span>
    </div>
  );
}
