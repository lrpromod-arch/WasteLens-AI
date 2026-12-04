import { useState } from 'react';
import { ImageOff } from 'lucide-react';

/**
 * Displays an analyzed waste image with SVG bounding box overlays
 * scaled accurately to the natural image resolution.
 */
export default function BoundingBoxPreview({ imageUrl, boundingBoxes = [], alt = 'Analyzed waste item' }) {
  const [dims, setDims] = useState(null);
  const [imgError, setImgError] = useState(false);

  const handleLoad = (e) => {
    const { naturalWidth, naturalHeight } = e.target;
    if (naturalWidth > 0 && naturalHeight > 0) {
      setDims({ width: naturalWidth, height: naturalHeight });
    }
  };

  if (!imageUrl || imgError) {
    return (
      <div className="flex h-64 w-full flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 text-slate-400">
        <ImageOff className="mb-2 h-7 w-7" />
        <span className="text-xs font-medium text-slate-500">Image preview unavailable</span>
      </div>
    );
  }

  return (
    <div className="relative w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-950">
      <img
        src={imageUrl}
        alt={alt}
        onLoad={handleLoad}
        onError={() => setImgError(true)}
        loading="lazy"
        decoding="async"
        className="block max-h-80 w-full object-contain"
      />
      {dims && Array.isArray(boundingBoxes) && boundingBoxes.length > 0 && (
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full"
          viewBox={`0 0 ${dims.width} ${dims.height}`}
          preserveAspectRatio="xMidYMid meet"
        >
          {boundingBoxes.map((item, idx) => {
            if (!item?.box || item.box.length !== 4) return null;
            const [x1, y1, x2, y2] = item.box;
            const w = Math.max(1, x2 - x1);
            const h = Math.max(1, y2 - y1);
            const labelText = `${item.label || 'waste'} ${
              item.confidence ? `${Math.round(item.confidence * 100)}%` : ''
            }`.trim();
            const strokeW = Math.max(2, dims.width * 0.005);
            const fontSize = Math.max(12, Math.round(dims.width * 0.028));
            const labelH = fontSize + 8;
            const labelY = Math.max(0, y1 - labelH);

            return (
              <g key={idx}>
                <rect
                  x={x1}
                  y={y1}
                  width={w}
                  height={h}
                  fill="rgba(16, 185, 129, 0.12)"
                  stroke="#10b981"
                  strokeWidth={strokeW}
                  rx={4}
                />
                <rect
                  x={x1}
                  y={labelY}
                  width={Math.min(dims.width - x1, labelText.length * fontSize * 0.62 + 12)}
                  height={labelH}
                  fill="#059669"
                  rx={3}
                />
                <text
                  x={x1 + 6}
                  y={labelY + fontSize}
                  fill="#ffffff"
                  fontSize={fontSize}
                  fontWeight="600"
                  fontFamily="Inter, sans-serif"
                >
                  {labelText}
                </text>
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
}
