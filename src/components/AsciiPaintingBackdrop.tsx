import { useEffect, useRef } from 'react';
import type { MedievalPainting } from '../lib/paintings';

interface AsciiPaintingBackdropProps {
  painting: MedievalPainting;
  showAscii: boolean;
}

// Pure ASCII density ramp (dark -> bright): crisp, unmistakable terminal glyphs
const ASCII_RAMP = ' .,:;irsXA253hMHGS#9B&@';

/**
 * Full-bleed atmospheric background combining an ethereal medieval oil painting
 * with a one-shot, edge-aware true ASCII character overlay (Sobel contour glyphs
 * `| - / \` + tonal ASCII density ramp rendered in Departure Mono).
 * Zero requestAnimationFrame loops — redraws only on painting/viewport change.
 */
export function AsciiPaintingBackdrop({
  painting,
  showAscii,
}: AsciiPaintingBackdropProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!showAscii) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let cancelled = false;
    let resizeTimer: number | null = null;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = painting.src;

    const renderAscii = () => {
      if (cancelled || !img.complete || !img.naturalWidth) return;

      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.floor(vw * dpr);
      canvas.height = Math.floor(vh * dpr);
      canvas.style.width = `${vw}px`;
      canvas.style.height = `${vh}px`;

      // Monospace character grid sized so individual ASCII glyphs are crisp & legible
      const cellW = vw < 768 ? 9 : 10;
      const cellH = vw < 768 ? 14 : 16;
      const cols = Math.ceil(vw / cellW);
      const rows = Math.ceil(vh / cellH);

      // Sample painting into offscreen (cols x rows) using cover-crop matching the <img>
      const sample = document.createElement('canvas');
      sample.width = cols;
      sample.height = rows;
      const sCtx = sample.getContext('2d', { willReadFrequently: true });
      if (!sCtx) return;

      const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
      const boxRatio = vw / Math.max(1, vh);
      let sx = 0;
      let sy = 0;
      let sw = img.naturalWidth;
      let sh = img.naturalHeight;
      if (imgRatio > boxRatio) {
        sw = img.naturalHeight * boxRatio;
        sx = (img.naturalWidth - sw) * 0.5;
      } else {
        sh = img.naturalWidth / boxRatio;
        sy = (img.naturalHeight - sh) * 0.36;
      }

      sCtx.drawImage(img, sx, sy, sw, sh, 0, 0, cols, rows);
      const pixels = sCtx.getImageData(0, 0, cols, rows).data;

      // Precompute grayscale luminance buffer for Sobel edge detection + contrast stretch
      const lum = new Float32Array(cols * rows);
      let minL = 255;
      let maxL = 0;
      for (let i = 0; i < cols * rows; i += 1) {
        const p = i * 4;
        const g = 0.299 * pixels[p] + 0.587 * pixels[p + 1] + 0.114 * pixels[p + 2];
        lum[i] = g;
        if (g < minL) minL = g;
        if (g > maxL) maxL = g;
      }
      const span = Math.max(24, maxL - minL);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, vw, vh);
      ctx.font = `${cellH - 3}px "Departure Mono", ui-monospace, SFMono-Regular, Menlo, monospace`;
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';

      const rampMax = ASCII_RAMP.length - 1;

      for (let y = 0; y < rows; y += 1) {
        const py = y * cellH;
        for (let x = 0; x < cols; x += 1) {
          const idx = y * cols + x;
          const norm = Math.max(0, Math.min(1, (lum[idx] - minL) / span));

          // Skip deepest shadows so negative space breathes cleanly
          if (norm < 0.08) continue;

          // Sobel directional gradient on interior cells for crisp structural contours
          let ch = ASCII_RAMP[Math.min(rampMax, Math.floor(norm * rampMax))];
          let isEdge = false;
          if (x > 0 && x < cols - 1 && y > 0 && y < rows - 1) {
            const tl = lum[(y - 1) * cols + (x - 1)];
            const tc = lum[(y - 1) * cols + x];
            const tr = lum[(y - 1) * cols + (x + 1)];
            const ml = lum[y * cols + (x - 1)];
            const mr = lum[y * cols + (x + 1)];
            const bl = lum[(y + 1) * cols + (x - 1)];
            const bc = lum[(y + 1) * cols + x];
            const br = lum[(y + 1) * cols + (x + 1)];

            const gx = -tl + tr - 2 * ml + 2 * mr - bl + br;
            const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
            const mag = Math.hypot(gx, gy) / 255;

            if (mag > 0.62) {
              isEdge = true;
              const angle = (Math.atan2(gy, gx) * 180) / Math.PI;
              const absA = ((angle % 180) + 180) % 180;
              // Tangent direction is perpendicular to gradient
              if (absA < 22.5 || absA >= 157.5) {
                ch = '|';
              } else if (absA < 67.5) {
                ch = '/';
              } else if (absA < 112.5) {
                ch = '-';
              } else {
                ch = '\\';
              }
            }
          }

          if (ch === ' ') continue;

          // Sample oil pigment, lift softly toward warm parchment-bone so ASCII stays ghostly & legible
          const p = idx * 4;
          const r = Math.min(255, Math.round(pixels[p] * 0.68 + 78));
          const g = Math.min(255, Math.round(pixels[p + 1] * 0.68 + 76));
          const b = Math.min(255, Math.round(pixels[p + 2] * 0.62 + 68));
          const alpha = isEdge
            ? Math.min(0.68, 0.34 + norm * 0.34)
            : Math.min(0.5, 0.14 + norm * 0.34);

          ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(2)})`;
          ctx.fillText(ch, x * cellW, py);
        }
      }
    };

    const scheduleRender = () => {
      if (resizeTimer) window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(renderAscii, 140);
    };

    img.onload = renderAscii;
    if (img.complete) renderAscii();
    window.addEventListener('resize', scheduleRender, { passive: true });
    document.fonts?.ready.then(() => {
      if (!cancelled) renderAscii();
    });

    return () => {
      cancelled = true;
      if (resizeTimer) window.clearTimeout(resizeTimer);
      window.removeEventListener('resize', scheduleRender);
    };
  }, [painting.src, showAscii]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none bg-[var(--color-stone-void)]"
    >
      {/* Layer 1: Ethereal medieval oil painting */}
      <img
        src={painting.src}
        alt=""
        className="h-full w-full object-cover object-[50%_36%] opacity-[0.26] brightness-[0.68] contrast-[1.12] saturate-[0.72] transition-opacity duration-500"
      />

      {/* Layer 2: Edge-aware true ASCII character tapestry */}
      {showAscii && (
        <canvas
          ref={canvasRef}
          className="absolute inset-0 h-full w-full"
        />
      )}

      {/* Layer 3: Subtle technical 24px grid + moody dark cloister vignette */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(234, 230, 220, 0.028) 1px, transparent 1px), linear-gradient(to bottom, rgba(234, 230, 220, 0.028) 1px, transparent 1px), radial-gradient(ellipse at 50% 35%, rgba(18, 19, 17, 0.22) 0%, rgba(18, 19, 17, 0.72) 85%)',
          backgroundSize: '24px 24px, 24px 24px, 100% 100%',
        }}
      />
    </div>
  );
}
