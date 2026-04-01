"use client";

/**
 * Shared drawing utilities for sticky-note rendering.
 * Kept standalone so both the live canvas and export renderer can reuse them.
 */

export function drawNotePaper(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  // Base paper gradient (cleaner).
  const g = ctx.createLinearGradient(x, y, x + s, y + s);
  g.addColorStop(0, "rgba(255, 247, 210, 1)");
  g.addColorStop(0.5, "rgba(246, 229, 170, 1)");
  g.addColorStop(1, "rgba(236, 216, 150, 1)");

  // Soft shadow.
  ctx.fillStyle = "rgba(0,0,0,0.25)";
  ctx.fillRect(x + 3, y + 4, s, s);

  ctx.fillStyle = g;
  ctx.fillRect(x, y, s, s);

  // Subtle grain.
  ctx.save();
  ctx.globalAlpha = 0.05;
  for (let i = 0; i < 140; i++) {
    const px = x + ((i * 41) % 103) * (s / 103);
    const py = y + ((i * 53) % 97) * (s / 97);
    const w = ((i * 17) % 9) * (s / 80);
    const h = ((i * 19) % 7) * (s / 90);
    ctx.fillStyle = i % 2 === 0 ? "rgba(0,0,0,0.6)" : "rgba(255,255,255,0.7)";
    ctx.fillRect(px, py, w, h);
  }
  ctx.restore();

  // Edge highlight.
  ctx.strokeStyle = "rgba(255,255,255,0.55)";
  ctx.lineWidth = Math.max(1, s * 0.02);
  ctx.strokeRect(x + 0.5, y + 0.5, s - 1, s - 1);

  // Border.
  ctx.strokeStyle = "rgba(0,0,0,0.16)";
  ctx.lineWidth = Math.max(1, s * 0.012);
  ctx.strokeRect(x + 1, y + 1, s - 2, s - 2);
}

export function drawLineInk(
  ctx: CanvasRenderingContext2D,
  s: number,
  sizePx: number,
  opacity: number,
  color: string,
  x0: number,
  y0: number,
  x1: number,
  y1: number
) {
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = opacity;
  ctx.strokeStyle = color;
  ctx.lineWidth = sizePx;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}

export function drawStrokeInk(
  ctx: CanvasRenderingContext2D,
  s: number,
  tool: "pen" | "pencil" | "marker" | "eraser",
  size: number,
  opacity: number,
  color: string | undefined,
  points: Array<{ x: number; y: number }>
) {
  const widthPx = Math.max(0.5, size * s);

  ctx.lineWidth = widthPx;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (tool === "eraser") {
    ctx.globalCompositeOperation = "destination-out";
    ctx.globalAlpha = opacity;
    ctx.strokeStyle = "rgba(0,0,0,1)";
  } else {
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = opacity;
    ctx.strokeStyle = color ?? "#111";
  }

  ctx.beginPath();
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const x = p.x * s;
    const y = p.y * s;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
}

export function drawRectInk(
  ctx: CanvasRenderingContext2D,
  s: number,
  size: number,
  opacity: number,
  color: string,
  a: { x: number; y: number },
  b: { x: number; y: number }
) {
  const x0 = Math.min(a.x, b.x) * s;
  const y0 = Math.min(a.y, b.y) * s;
  const x1 = Math.max(a.x, b.x) * s;
  const y1 = Math.max(a.y, b.y) * s;
  const w = x1 - x0;
  const h = y1 - y0;
  const lineWidth = Math.max(0.5, size * s);

  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = opacity;
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeRect(x0, y0, w, h);
}

export function drawCircleInk(
  ctx: CanvasRenderingContext2D,
  s: number,
  size: number,
  opacity: number,
  color: string,
  center: { x: number; y: number },
  radius: number
) {
  const cx = center.x * s;
  const cy = center.y * s;
  const r = radius * s;
  const lineWidth = Math.max(0.5, size * s);

  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = opacity;
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
}
