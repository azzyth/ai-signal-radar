import { useEffect, useRef, useState } from 'react';
import type { MedievalPainting } from '../lib/paintings';
import { MEDIEVAL_PAINTINGS } from '../lib/paintings';

interface AsciiDitherPlateProps {
  painting: MedievalPainting;
  plateCode: string;
  onSelectPainting?: (painting: MedievalPainting) => void;
}

/**
 * Displays an uncropped medieval oil painting plate inside an archival reticle frame
 * paired with a live, zero-idle-CPU 1-bit Atkinson dithered engraving canvas below.
 */
export function AsciiDitherPlate({
  painting,
  plateCode,
  onSelectPainting,
}: AsciiDitherPlateProps) {
  const [showDither, setShowDither] = useState(true);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!showDither) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = painting.src;

    const renderDither = () => {
      if (cancelled || !img.complete || !img.naturalWidth) return;

      // Crisp 1-bit Macintosh / woodcut resolution scaled up cleanly with image-rendering: pixelated
      const w = 280;
      const h = 132;
      canvas.width = w;
      canvas.height = h;

      // Center-crop cover into (w, h)
      const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
      const boxRatio = w / h;
      let sx = 0;
      let sy = 0;
      let sw = img.naturalWidth;
      let sh = img.naturalHeight;
      if (imgRatio > boxRatio) {
        sw = img.naturalHeight * boxRatio;
        sx = (img.naturalWidth - sw) * 0.5;
      } else {
        sh = img.naturalWidth / boxRatio;
        sy = (img.naturalHeight - sh) * 0.38;
      }

      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
      const imgData = ctx.getImageData(0, 0, w, h);
      const d = imgData.data;

      // Grayscale luminance array with mild contrast lift for medieval chiaroscuro
      const lum = new Float32Array(w * h);
      for (let i = 0; i < w * h; i += 1) {
        const p = i * 4;
        const g = 0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2];
        lum[i] = Math.max(0, Math.min(255, (g - 118) * 1.28 + 128));
      }

      // Atkinson 1-bit error diffusion dithering (crisp archival woodcut feel)
      for (let y = 0; y < h; y += 1) {
        for (let x = 0; x < w; x += 1) {
          const idx = y * w + x;
          const oldVal = lum[idx];
          const newVal = oldVal >= 128 ? 255 : 0;
          const err = (oldVal - newVal) / 8;

          const p = idx * 4;
          if (newVal === 255) {
            // Warm bone white (#EAE6DC)
            d[p] = 234;
            d[p + 1] = 230;
            d[p + 2] = 220;
            d[p + 3] = 255;
          } else {
            // Stone charcoal (#121311)
            d[p] = 18;
            d[p + 1] = 19;
            d[p + 2] = 17;
            d[p + 3] = 255;
          }

          if (x + 1 < w) lum[idx + 1] += err;
          if (x + 2 < w) lum[idx + 2] += err;
          if (y + 1 < h) {
            if (x - 1 >= 0) lum[idx + w - 1] += err;
            lum[idx + w] += err;
            if (x + 1 < w) lum[idx + w + 1] += err;
          }
          if (y + 2 < h) lum[idx + 2 * w] += err;
        }
      }

      ctx.putImageData(imgData, 0, 0);
    };

    img.onload = renderDither;
    if (img.complete) renderDither();

    return () => {
      cancelled = true;
    };
  }, [painting.src, showDither]);

  return (
    <div className="space-y-3">
      {/* Header + Plate Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-grid-line)] pb-2">
        <span className="font-pixel text-[11px] uppercase text-[var(--color-bone)]">
          INSPECTOR: {plateCode} // {painting.shortLabel.toUpperCase()}
        </span>
        {onSelectPainting && (
          <select
            aria-label="Select archival medieval painting"
            value={painting.id}
            onChange={(e) => {
              const found = MEDIEVAL_PAINTINGS.find((p) => p.id === e.target.value);
              if (found) onSelectPainting(found);
            }}
            className="border border-[var(--color-grid-line)] bg-[var(--color-stone-void)] px-2 py-0.5 font-pixel text-[11px] text-[var(--color-ash)] hover:border-[var(--color-grid-strong)]"
          >
            {MEDIEVAL_PAINTINGS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.shortLabel.toUpperCase()} ({p.year})
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Uncropped Oil Painting Plate with Archival Reticle Ticks */}
      <div className="relative overflow-hidden border border-[var(--color-grid-strong)] bg-[var(--color-stone-void)]">
        <div className="flex items-center justify-between border-b border-[var(--color-grid-line)] bg-[var(--color-stone-void)]/95 px-2.5 py-1 font-pixel text-[11px] text-[var(--color-ash)]">
          <span className="truncate">{painting.title.toUpperCase()}</span>
          <span className="shrink-0 text-[var(--color-ash-dim)]">
            {painting.artist.toUpperCase()} · {painting.year}
          </span>
        </div>

        <div className="relative aspect-[21/10] w-full overflow-hidden bg-[var(--color-stone-void)]">
          <img
            src={painting.src}
            alt={`${painting.title} by ${painting.artist}`}
            className="h-full w-full object-cover object-center"
          />
          {/* Archival corner calibration marks */}
          <span aria-hidden="true" className="pointer-events-none absolute top-2 left-2 h-3 w-3 border-t border-l border-[var(--color-bone)]/70" />
          <span aria-hidden="true" className="pointer-events-none absolute top-2 right-2 h-3 w-3 border-t border-r border-[var(--color-bone)]/70" />
          <span aria-hidden="true" className="pointer-events-none absolute bottom-2 left-2 h-3 w-3 border-b border-l border-[var(--color-bone)]/70" />
          <span aria-hidden="true" className="pointer-events-none absolute right-2 bottom-2 h-3 w-3 border-r border-b border-[var(--color-bone)]/70" />
        </div>
      </div>

      {/* 1-Bit Atkinson ASCII/Woodcut Dither Preview */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="font-pixel text-[11px] uppercase text-[var(--color-ash)]">
            1-BIT DITHER PLATE
          </span>
          <button
            type="button"
            onClick={() => setShowDither((v) => !v)}
            className="border border-[var(--color-grid-line)] bg-[var(--color-stone-void)] px-2 py-0.5 font-pixel text-[11px] text-[var(--color-bone)] transition hover:border-[var(--color-amber)]"
          >
            [TOGGLED: {showDither ? 'ON' : 'OFF'}]
          </button>
        </div>

        {showDither && (
          <div className="overflow-hidden border border-[var(--color-grid-line)] bg-[var(--color-stone-void)]">
            <canvas
              ref={canvasRef}
              aria-label={`1-bit dithered engraving of ${painting.title}`}
              className="block aspect-[280/132] w-full"
              style={{ imageRendering: 'pixelated' }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
