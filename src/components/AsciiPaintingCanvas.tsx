import { useEffect, useRef } from 'react';

export type AsciiBackdropMode = 'A' | 'B' | 'OFF';

interface AsciiPaintingCanvasProps {
  imageSrc: string;
  mode: AsciiBackdropMode;
  animate: boolean;
}

const CHROMATIC_RAMP = ' .,:;-=+xts%#@';
const MONO_RAMP = '  ..,:;-=+*#%@';

/**
 * Renders the active medieval oil painting into a monospace ASCII glyph matrix
 * on load/resize/mode-change (zero per-frame JS redraw loop; ambient motion is CSS-only).
 */
export function AsciiPaintingCanvas({
  imageSrc,
  mode,
  animate,
}: AsciiPaintingCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || mode === 'OFF') return;

    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    let cancelled = false;
    let resizeTimer = 0;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = imageSrc;

    const sampleCanvas = document.createElement('canvas');
    const sampleCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });

    const renderOnce = () => {
      if (cancelled || !img.complete || !img.naturalWidth || !sampleCtx) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      canvas.width = Math.floor(vw * dpr);
      canvas.height = Math.floor(vh * dpr);
      canvas.style.width = `${vw}px`;
      canvas.style.height = `${vh}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const cellW = vw < 640 ? 9 : 11;
      const cellH = vw < 640 ? 13 : 15;
      const cols = Math.ceil(vw / cellW);
      const rows = Math.ceil(vh / cellH);

      sampleCanvas.width = cols;
      sampleCanvas.height = rows;

      const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
      const viewRatio = vw / Math.max(1, vh);
      let sx = 0;
      let sy = 0;
      let sw = img.naturalWidth;
      let sh = img.naturalHeight;

      if (imgRatio > viewRatio) {
        sw = img.naturalHeight * viewRatio;
        sx = (img.naturalWidth - sw) * 0.5;
      } else {
        sh = img.naturalWidth / viewRatio;
        sy = (img.naturalHeight - sh) * 0.42;
      }

      sampleCtx.drawImage(img, sx, sy, sw, sh, 0, 0, cols, rows);
      const pixels = sampleCtx.getImageData(0, 0, cols, rows).data;

      ctx.fillStyle = '#090E14';
      ctx.fillRect(0, 0, vw, vh);

      const isChromatic = mode === 'A';
      const ramp = isChromatic ? CHROMATIC_RAMP : MONO_RAMP;
      const rampMax = ramp.length - 1;

      ctx.font = `${cellH - 3}px "JetBrains Mono", ui-monospace, monospace`;
      ctx.textBaseline = 'top';

      for (let y = 0; y < rows; y += 1) {
        const py = y * cellH;
        for (let x = 0; x < cols; x += 1) {
          const idx = (y * cols + x) * 4;
          const r = pixels[idx];
          const g = pixels[idx + 1];
          const b = pixels[idx + 2];
          const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
          const ch = ramp[Math.floor(lum * rampMax)];

          if (isChromatic) {
            if (lum > 0.56) {
              const alpha = Math.min(0.30, (lum - 0.45) * 0.60);
              ctx.fillStyle = `rgba(${Math.round(r * 0.85)}, ${Math.round(g * 0.85)}, ${Math.round(b * 0.85)}, ${alpha.toFixed(3)})`;
              ctx.fillRect(x * cellW, py, cellW - 1, cellH - 1);
            }
            if (ch !== ' ') {
              const gr = Math.min(255, Math.round(r * 0.92 + 12));
              const gg = Math.min(255, Math.round(g * 0.96 + 18));
              const gb = Math.min(255, Math.round(b * 1.05 + 24));
              ctx.fillStyle = `rgba(${gr}, ${gg}, ${gb}, ${(0.24 + lum * 0.56).toFixed(3)})`;
              ctx.fillText(ch, x * cellW + 1, py + 1);
            }
          } else if (ch !== ' ') {
            ctx.fillStyle = `rgba(122, 186, 198, ${(0.08 + lum * 0.25).toFixed(3)})`;
            ctx.fillText(ch, x * cellW + 1, py + 1);
          }
        }
      }
    };

    img.onload = renderOnce;
    if (img.complete) renderOnce();

    const handleResize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(renderOnce, 120);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      cancelled = true;
      window.clearTimeout(resizeTimer);
      window.removeEventListener('resize', handleResize);
    };
  }, [imageSrc, mode]);

  if (mode === 'OFF') {
    return (
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#090E14]">
        <img
          src={imageSrc}
          alt=""
          aria-hidden="true"
          className="h-full w-full object-cover opacity-22 saturate-75"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse at 50% 20%, rgba(10,16,22,0.55) 0%, rgba(9,14,20,0.92) 78%)',
          }}
        />
      </div>
    );
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#090E14]">
      <canvas
        ref={canvasRef}
        className={`block h-full w-full ${animate ? 'veil-canvas-breath' : ''}`}
        aria-hidden="true"
      />
      <div
        className="absolute inset-0"
        style={{
          background:
            mode === 'A'
              ? 'radial-gradient(ellipse 75% 75% at 50% 42%, rgba(9,14,20,0.68) 0%, rgba(9,14,20,0.34) 68%, rgba(9,14,20,0.72) 100%)'
              : 'radial-gradient(ellipse 80% 80% at 50% 40%, rgba(9,14,20,0.35) 0%, rgba(9,14,20,0.78) 100%)',
        }}
      />
    </div>
  );
}
