// Convert a pixel bounding box (relative to the viewport) into a hotspot
// expressed as percentages, with optional padding so the ring surrounds the
// target rather than hugging it. All outputs are clamped to [0, 100].

export function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export function boxToHotspot(box, viewport, padPx = 6) {
  if (!box || !viewport || !viewport.width || !viewport.height) return null;
  const vw = viewport.width;
  const vh = viewport.height;
  const x = box.x - padPx;
  const y = box.y - padPx;
  const w = box.width + padPx * 2;
  const h = box.height + padPx * 2;
  const left = clamp((x / vw) * 100, 0, 100);
  const top = clamp((y / vh) * 100, 0, 100);
  return {
    x: round(left),
    y: round(top),
    w: round(clamp((w / vw) * 100, 0, 100 - left)),
    h: round(clamp((h / vh) * 100, 0, 100 - top))
  };
}

function round(n) {
  return Math.round(n * 100) / 100;
}
