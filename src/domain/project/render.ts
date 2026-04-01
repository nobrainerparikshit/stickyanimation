"use client";

import type { StickyAnimationProject } from "./projectTypes";
import { parseNoteKey } from "./projectTypes";
import {
  drawCircleInk,
  drawLineInk,
  drawNotePaper,
  drawRectInk,
  drawStrokeInk,
} from "./draw";

export type RenderedFrame = {
  pngData: Uint8Array;
  durationFrames: number;
};

function computeGrid(project: StickyAnimationProject, sizePx: number) {
  // Single full-page sticky.
  const rows = 1;
  const cols = 1;
  const gap = 0;

  const cellPx = Math.floor(
    Math.max(
      4,
      Math.min(
        (sizePx - gap * (cols - 1)) / cols,
        (sizePx - gap * (rows - 1)) / rows
      )
    )
  );

  const gridW = cols * cellPx + gap * (cols - 1);
  const gridH = rows * cellPx + gap * (rows - 1);
  const offsetX = Math.floor((sizePx - gridW) / 2);
  const offsetY = Math.floor((sizePx - gridH) / 2);

  return { rows, cols, gap, cellPx, gridW, gridH, offsetX, offsetY };
}

async function canvasToPngUint8(canvas: HTMLCanvasElement) {
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), "image/png")
  );
  if (!blob) throw new Error("Failed to encode PNG");
  const buffer = await blob.arrayBuffer();
  return new Uint8Array(buffer);
}

/**
 * Rasterize a single frame to a square canvas of sizePx.
 */
export async function renderFrame(
  project: StickyAnimationProject,
  frameIndex: number,
  sizePx = 1024,
  background = "#07070a"
): Promise<RenderedFrame> {
  const frame = project.frames[frameIndex];
  if (!frame) throw new Error("Frame not found");

  const grid = computeGrid(project, sizePx);

  const canvas = document.createElement("canvas");
  canvas.width = sizePx;
  canvas.height = sizePx;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No 2D context");

  // Background.
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, sizePx, sizePx);

  const step = grid.cellPx + grid.gap;

  // Paper.
  for (let r = 0; r < grid.rows; r++) {
    for (let c = 0; c < grid.cols; c++) {
      const x = grid.offsetX + c * step;
      const y = grid.offsetY + r * step;
      drawNotePaper(ctx, x, y, grid.cellPx);
    }
  }

  // Ink.
  const noteKeys = Object.keys(frame.notes);
  for (const key of noteKeys) {
    const drawing = frame.notes[key];
    if (!drawing?.ops?.length) continue;
    const { row, col } = parseNoteKey(key);
    const noteX = grid.offsetX + col * step;
    const noteY = grid.offsetY + row * step;

    ctx.save();
    ctx.beginPath();
    ctx.rect(noteX, noteY, grid.cellPx, grid.cellPx);
    ctx.clip();
    ctx.translate(noteX, noteY);

    for (const op of drawing.ops) {
      if (op.kind === "stroke") {
        drawStrokeInk(
          ctx,
          grid.cellPx,
          op.tool,
          op.size,
          op.opacity,
          op.tool === "eraser" ? undefined : op.color ?? "#111",
          op.points
        );
      } else if (op.kind === "line") {
        drawLineInk(
          ctx,
          grid.cellPx,
          grid.cellPx * op.size,
          op.opacity,
          op.color,
          op.a.x * grid.cellPx,
          op.a.y * grid.cellPx,
          op.b.x * grid.cellPx,
          op.b.y * grid.cellPx
        );
      } else if (op.kind === "rect") {
        drawRectInk(ctx, grid.cellPx, op.size, op.opacity, op.color, op.a, op.b);
      } else if (op.kind === "circle") {
        drawCircleInk(
          ctx,
          grid.cellPx,
          op.size,
          op.opacity,
          op.color,
          op.center,
          op.radius
        );
      }
    }

    ctx.restore();
  }

  const pngData = await canvasToPngUint8(canvas);
  return { pngData, durationFrames: frame.durationFrames };
}

export async function renderAllFrames(
  project: StickyAnimationProject,
  sizePx = 1024,
  background = "#07070a"
): Promise<RenderedFrame[]> {
  const results: RenderedFrame[] = [];
  for (let i = 0; i < project.frames.length; i++) {
    results.push(await renderFrame(project, i, sizePx, background));
  }
  return results;
}
