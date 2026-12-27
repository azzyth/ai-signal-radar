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
 * Real-time HTML5 Canvas ASCII renderer that samples a local medieval oil painting
 * pixel-by-pixel into a chromatic or monochrome monospace glyph matrix.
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
    let rafId = 0;
    let imgLoaded = false;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = imageSrc;

    // Cached downsampled pixel buffer so resize & shimmer stay lightweight
    const sampleCanvas = document.createElement('canvas');
    const sampleCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });

    let cols = 0;
    let rows = 0;
    let cellW = 10;
    let cellH = 14;
    let pixels: Uint8ClampedArray | null = null;

    const computeSample = () => {
      if (!imgLoaded || !sampleCtx) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      canvas.width = Math.floor(vw * dpr);
      canvas.height = Math.floor(vh * dpr);
      canvas.style.width = `${vw}px`;
      canvas.style.height = `${vh}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      cellW = vw < 640 ? 9 : 11;
      cellH = vw < 640 ? 13 : 15;
      cols = Math.ceil(vw / cellW);
      rows = Math.ceil(vh / cellH);

      sampleCanvas.width = cols;
      sampleCanvas.height = rows;

      // Object-fit: cover sampling of the medieval painting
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
      pixels = sampleCtx.getImageData(0, 0, cols, rows).data;
    };

    const drawFrame = (timeMs: number) => {
      if (cancelled || !pixels || cols === 0 || rows === 0) return;

      const vw = window.innerWidth;
      const vh = window.innerHeight;

      // Deep nocturnal obsidian canvas base
      ctx.fillStyle = '#090E14';
      ctx.fillRect(0, 0, vw, vh);

      const isChromatic = mode === 'A';
      const ramp = isChromatic ? CHROMATIC_RAMP : MONO_RAMP;
      const rampMax = ramp.length - 1;
      const phase = animate ? timeMs * 0.00055 : 0;

      ctx.font = `${cellH - 3}px "JetBrains Mono", ui-monospace, monospace`;
      ctx.textBaseline = 'top';

      // Subtle architectural cell grid lines in Mode A (like reference image 1)
      if (isChromatic) {
        ctx.strokeStyle = 'rgba(107, 176, 188, 0.045)';
        ctx.lineWidth = 0.5;
      }

      for (let y = 0; y < rows; y += 1) {
        const py = y * cellH;
        for (let x = 0; x < cols; x += 1) {
          const idx = (y * cols + x) * 4;
          const r = pixels[idx];
          const g = pixels[idx + 1];
          const b = pixels[idx + 2];

          // Perceptual luminance
          const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

          // Gentle atmospheric drift shimmer on mid-high luminance cells
          const wave = animate
            ? Math.sin(x * 0.17 + y * 0.11 + phase) * 0.045
            : 0;
          const adjLum = Math.max(0, Math.min(1, lum + wave));

          const charIdx = Math.floor(adjLum * rampMax);
          const ch = ramp[charIdx];

          if (isChromatic) {
            // Paint tinted dark cell background on highlight pockets (lighthouse-style blocks)
            if (adjLum > 0.56) {
              const alpha = Math.min(0.32, (adjLum - 0.45) * 0.62);
              ctx.fillStyle = `rgba(${Math.round(r * 0.85)}, ${Math.round(g * 0.85)}, ${Math.round(b * 0.85)}, ${alpha.toFixed(3)})`;
              ctx.fillRect(x * cellW, py, cellW - 1, cellH - 1);
            }
            if (ch !== ' ') {
              // Cool nocturnal grading: keep reds/golds vivid, pull midtones slightly cool
              const gr = Math.min(255, Math.round(r * 0.92 + 12));
              const gg = Math.min(255, Math.round(g * 0.96 + 18));
              const gb = Math.min(255, Math.round(b * 1.05 + 24));
              const glyphAlpha = 0.24 + adjLum * 0.58;
              ctx.fillStyle = `rgba(${gr}, ${gg}, ${gb}, ${glyphAlpha.toFixed(3)})`;
              ctx.fillText(ch, x * cellW + 1, py + 1);
            }
          } else if (ch !== ' ') {
            // Mode B: Nocturne monochrome verdigris-silver ASCII ghost layer
            const glyphAlpha = 0.08 + adjLum * 0.26;
            ctx.fillStyle = `rgba(122, 186, 198, ${glyphAlpha.toFixed(3)})`;
            ctx.fillText(ch, x * cellW + 1, py + 1);
          }
        }
      }

      if (animate) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    let lastRender = 0;
    const throttledLoop = (now: number) => {
      if (cancelled) return;
      if (now - lastRender >= 110) {
        lastRender = now;
        drawFrame(now);
      }
      rafId = window.requestAnimationFrame(throttledLoop);
    };

    img.onload = () => {
      if (cancelled) return;
      imgLoaded = true;
      computeSample();
      drawFrame(0);
      if (animate) {
        rafId = window.requestAnimationFrame(throttledLoop);
      }
    };

    const handleResize = () => {
      computeSample();
      drawFrame(performance.now());
    };
    window.addEventListener('resize', handleResize);

    return () => {
      cancelled = true;
      window.removeEventListener('resize', handleResize);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [imageSrc, mode, animate]);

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
      <canvas ref={canvasRef} className="block h-full w-full" aria-hidden="true" />
      {/* Subtle radial vignette keeping the center workbench effortlessly legible */}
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
