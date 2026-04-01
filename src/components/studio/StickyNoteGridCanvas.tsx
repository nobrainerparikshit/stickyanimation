"use client";

import { useEffect, useMemo, useRef } from "react";
import type {
  Operation,
  StickyAnimationProject,
  ToolType,
} from "@/domain/project/projectTypes";
import { parseNoteKey } from "@/domain/project/projectTypes";
import {
  drawCircleInk,
  drawLineInk,
  drawNotePaper,
  drawRectInk,
  drawStrokeInk,
} from "@/domain/project/draw";
import { useResizeObserver } from "@/hooks/useResizeObserver";

export function StickyNoteGridCanvas({
  project,
  frameIndex,
  activeTool,
  brushColor,
  brushSize,
  brushOpacity,
  onionEnabled,
  onionPrevAlpha,
  onionNextAlpha,
  onCommitOperations,
  onDrawingStart,
}: {
  project: StickyAnimationProject;
  frameIndex: number;
  activeTool: ToolType;
  brushColor: string;
  brushSize: number; // normalized
  brushOpacity: number; // 0..1
  onionEnabled: boolean;
  onionPrevAlpha: number;
  onionNextAlpha: number;
  onCommitOperations: (ops: Array<{ noteKey: string; op: Operation }>) => void;
  onDrawingStart?: () => void;
}) {
  const { bounds, ref } = useResizeObserver<HTMLDivElement>();
  const paperCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const inkCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const grid = useMemo(() => {
    // Force single full-page sticky for a simpler drawing surface.
    const rows = 1;
    const cols = 1;
    const desiredGap = 0;

    const w = bounds.width;
    const h = bounds.height;
    if (!w || !h) return null;

    const maxGap = Math.floor(Math.min(w / cols, h / rows) * 0.12);
    const gap = Math.max(0, Math.min(desiredGap, maxGap));

    const cellPx = Math.floor(
      Math.max(
        6,
        Math.min(
          (w - gap * (cols - 1)) / cols,
          (h - gap * (rows - 1)) / rows
        )
      )
    );

    const gridW = cols * cellPx + gap * (cols - 1);
    const gridH = rows * cellPx + gap * (rows - 1);

    return { rows, cols, gap, cellPx, gridW, gridH };
  }, [bounds.height, bounds.width]);

  const gridRef = useRef(grid);
  gridRef.current = grid;

  const dprRef = useRef(1);
  const artCacheRef = useRef<Map<string, HTMLCanvasElement> | null>(null);

  const transientOpsRef = useRef<Array<{ noteKey: string; op: Operation }>>([]);
  const drawingStateRef = useRef<{
    kind: "stroke" | "shape";
    activeNoteKey: string | null;
    activeStroke: Operation | null;
    activeShape: Operation | null;
    shapeAnchor?: { x: number; y: number };
    pointerDown: boolean;
  }>({
    kind: "stroke",
    activeNoteKey: null,
    activeStroke: null,
    activeShape: null,
    shapeAnchor: undefined,
    pointerDown: false,
  });

  const requestDrawRef = useRef<number | null>(null);

  // Invalidate cached art whenever project frame data changes.
  useEffect(() => {
    if (artCacheRef.current) artCacheRef.current.clear();
    drawInk();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.frames, frameIndex]);

  function getNoteKeyFromLocal(x: number, y: number) {
    const g = gridRef.current;
    if (!g) return null;
    const step = g.cellPx + g.gap;
    const col = Math.floor(x / step);
    const row = Math.floor(y / step);
    if (row < 0 || col < 0 || row >= g.rows || col >= g.cols) return null;
    const localX = x - col * step;
    const localY = y - row * step;
    if (localX < 0 || localX > g.cellPx) return null;
    if (localY < 0 || localY > g.cellPx) return null;
    return `${row}:${col}`;
  }

  function getPointInNoteNormalized(x: number, y: number, noteKey: string) {
    const g = gridRef.current;
    if (!g) return { x: 0, y: 0 };
    const { row, col } = parseNoteKey(noteKey);
    const step = g.cellPx + g.gap;
    const noteX = col * step;
    const noteY = row * step;
    const nx = (x - noteX) / g.cellPx;
    const ny = (y - noteY) / g.cellPx;
    return { x: Math.max(0, Math.min(1, nx)), y: Math.max(0, Math.min(1, ny)) };
  }

  function makeFrameArtCanvas(frame: StickyAnimationProject["frames"][number], withTransient?: boolean) {
    const g = gridRef.current;
    const inkCanvas = inkCanvasRef.current;
    if (!g || !inkCanvas) return null;

    const dpr = dprRef.current;
    const w = g.gridW;
    const h = g.gridH;

    const cache = artCacheRef.current;
    if (!cache) return null;

    if (!withTransient) {
      const cached = cache.get(frame.id);
      if (cached) return cached;
    }

    const c = document.createElement("canvas");
    c.width = Math.floor(w * dpr);
    c.height = Math.floor(h * dpr);
    const ctx = c.getContext("2d");
    if (!ctx) return null;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.clearRect(0, 0, w, h);

    const noteKeys = Object.keys(frame.notes);
    const step = g.cellPx + g.gap;

    for (const key of noteKeys) {
      const noteDrawing = frame.notes[key];
      if (!noteDrawing?.ops?.length) continue;
      const { row, col } = parseNoteKey(key);
      const noteX = col * step;
      const noteY = row * step;

      ctx.save();
      ctx.beginPath();
      ctx.rect(noteX, noteY, g.cellPx, g.cellPx);
      ctx.clip();
      // Translate into note-local coordinates for simpler drawing math.
      ctx.translate(noteX, noteY);

      for (const op of noteDrawing.ops) {
        if (op.kind === "stroke") {
          const color =
            op.tool === "eraser"
              ? undefined
              : op.color ?? brushColor;
          drawStrokeInk(
            ctx,
            g.cellPx,
            op.tool,
            op.size,
            op.opacity,
            color,
            op.points
          );
        } else if (op.kind === "line") {
          drawLineInk(
            ctx,
            g.cellPx,
            g.cellPx * op.size,
            op.opacity,
            op.color,
            op.a.x * g.cellPx,
            op.a.y * g.cellPx,
            op.b.x * g.cellPx,
            op.b.y * g.cellPx
          );
        } else if (op.kind === "rect") {
          drawRectInk(ctx, g.cellPx, op.size, op.opacity, op.color, op.a, op.b);
        } else if (op.kind === "circle") {
          drawCircleInk(
            ctx,
            g.cellPx,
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

    if (!withTransient) {
      cache.set(frame.id, c);
    }

    // Transient overlay: draw after cached operations.
    if (withTransient && transientOpsRef.current.length) {
      for (const { noteKey, op } of transientOpsRef.current) {
        const { row, col } = parseNoteKey(noteKey);
        const noteX = col * step;
        const noteY = row * step;
        ctx.save();
        ctx.beginPath();
        ctx.rect(noteX, noteY, g.cellPx, g.cellPx);
        ctx.clip();
        ctx.translate(noteX, noteY);
        if (op.kind === "stroke") {
          drawStrokeInk(
            ctx,
            g.cellPx,
            op.tool,
            op.size,
            op.opacity,
            op.tool === "eraser" ? undefined : op.color ?? brushColor,
            op.points
          );
        } else if (op.kind === "line") {
          drawLineInk(
            ctx,
            g.cellPx,
            g.cellPx * op.size,
            op.opacity,
            op.color,
            op.a.x * g.cellPx,
            op.a.y * g.cellPx,
            op.b.x * g.cellPx,
            op.b.y * g.cellPx
          );
        } else if (op.kind === "rect") {
          drawRectInk(ctx, g.cellPx, op.size, op.opacity, op.color, op.a, op.b);
        } else if (op.kind === "circle") {
          drawCircleInk(
            ctx,
            g.cellPx,
            op.size,
            op.opacity,
            op.color,
            op.center,
            op.radius
          );
        }
        ctx.restore();
      }
    }

    return c;
  }

  function drawInk() {
    const canvas = inkCanvasRef.current;
    const g = gridRef.current;
    if (!canvas || !g) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, g.gridW, g.gridH);

    const frames = project.frames;
    if (!frames.length) return;

    const current = frames[frameIndex];
    const len = frames.length;
    const prevIndex = frameIndex - 1 < 0 ? (project.timeline.loop ? len - 1 : 0) : frameIndex - 1;
    const nextIndex = frameIndex + 1 >= len ? (project.timeline.loop ? 0 : len - 1) : frameIndex + 1;
    const prev = frames[prevIndex];
    const next = frames[nextIndex];

    // Onion skin: rasterize each frame fully, then apply alpha on top.
    if (onionEnabled && len > 1) {
      const prevArt = makeFrameArtCanvas(prev);
      const nextArt = makeFrameArtCanvas(next);
      if (prevArt) {
        ctx.globalAlpha = onionPrevAlpha;
        ctx.drawImage(prevArt, 0, 0, g.gridW, g.gridH);
      }
      if (nextArt) {
        ctx.globalAlpha = onionNextAlpha;
        ctx.drawImage(nextArt, 0, 0, g.gridW, g.gridH);
      }
      ctx.globalAlpha = 1;
    }

    const currentArt = transientOpsRef.current.length
      ? makeFrameArtCanvas(current, true)
      : makeFrameArtCanvas(current);
    if (currentArt) ctx.drawImage(currentArt, 0, 0, g.gridW, g.gridH);

    void current;
  }

  useEffect(() => {
    if (!grid) return;
    const paper = paperCanvasRef.current;
    const ink = inkCanvasRef.current;
    if (!paper || !ink) return;
    const paperCtx = paper.getContext("2d");
    const inkCtx = ink.getContext("2d");
    if (!paperCtx || !inkCtx) return;

    const dpr = Math.max(1, Math.min(2.25, window.devicePixelRatio || 1));
    dprRef.current = dpr;

    artCacheRef.current = new Map();

    // Paper canvas
    paper.width = Math.floor(grid.gridW * dpr);
    paper.height = Math.floor(grid.gridH * dpr);
    paper.style.width = `${grid.gridW}px`;
    paper.style.height = `${grid.gridH}px`;
    paperCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    paperCtx.clearRect(0, 0, grid.gridW, grid.gridH);
    for (let r = 0; r < grid.rows; r++) {
      for (let c = 0; c < grid.cols; c++) {
        const x = c * (grid.cellPx + grid.gap);
        const y = r * (grid.cellPx + grid.gap);
        drawNotePaper(paperCtx, x, y, grid.cellPx);
      }
    }

    // Ink canvas
    ink.width = Math.floor(grid.gridW * dpr);
    ink.height = Math.floor(grid.gridH * dpr);
    ink.style.width = `${grid.gridW}px`;
    ink.style.height = `${grid.gridH}px`;
    inkCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    transientOpsRef.current = [];
    drawingStateRef.current.pointerDown = false;

    drawInk();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [grid]);

  useEffect(() => {
    // Re-render ink when project model or frame changes.
    drawInk();
  });

  return (
    <div ref={ref} className="w-full h-full flex items-center justify-center">
      <div
        className="relative"
        style={
          grid
            ? { width: grid.gridW, height: grid.gridH }
            : { width: 0, height: 0 }
        }
      >
        <canvas ref={paperCanvasRef} className="absolute inset-0 block" />
        <canvas
          ref={inkCanvasRef}
          className="absolute inset-0 block touch-none"
          onPointerDown={(e) => {
            const g = gridRef.current;
            const canvas = inkCanvasRef.current;
            if (!g || !canvas) return;
            if (e.button !== 0) return;
            e.preventDefault();
            canvas.setPointerCapture(e.pointerId);
            if (onDrawingStart) onDrawingStart();

            const rect = canvas.getBoundingClientRect();
            const localX = e.clientX - rect.left;
            const localY = e.clientY - rect.top;

            const noteKey = getNoteKeyFromLocal(localX, localY);
            if (!noteKey) return;

            // Reset transient preview.
            transientOpsRef.current = [];
            drawingStateRef.current.pointerDown = true;
            drawingStateRef.current.activeNoteKey = noteKey;
            drawingStateRef.current.activeStroke = null;
            drawingStateRef.current.activeShape = null;

            const p = getPointInNoteNormalized(localX, localY, noteKey);
            if (
              activeTool === "pen" ||
              activeTool === "pencil" ||
              activeTool === "marker" ||
              activeTool === "eraser"
            ) {
              drawingStateRef.current.kind = "stroke";
              const op: Operation = {
                id: crypto.randomUUID(),
                kind: "stroke",
                tool: activeTool,
                size: brushSize,
                opacity: brushOpacity,
                color:
                  activeTool === "eraser" ? undefined : brushColor,
                points: [p, p],
              };
              drawingStateRef.current.activeStroke = op;
              transientOpsRef.current = [{ noteKey, op }];
              if (requestDrawRef.current) {
                cancelAnimationFrame(requestDrawRef.current);
              }
              requestDrawRef.current = requestAnimationFrame(drawInk);
            } else if (
              activeTool === "line" ||
              activeTool === "rect" ||
              activeTool === "circle"
            ) {
              drawingStateRef.current.kind = "shape";
              const anchor = p;
              drawingStateRef.current.shapeAnchor = anchor;

              if (activeTool === "line") {
                drawingStateRef.current.activeShape = {
                  id: crypto.randomUUID(),
                  kind: "line",
                  tool: "line",
                  size: brushSize,
                  opacity: brushOpacity,
                  color: brushColor,
                  a: anchor,
                  b: p,
                };
              } else if (activeTool === "rect") {
                drawingStateRef.current.activeShape = {
                  id: crypto.randomUUID(),
                  kind: "rect",
                  tool: "rect",
                  size: brushSize,
                  opacity: brushOpacity,
                  color: brushColor,
                  a: anchor,
                  b: p,
                };
              } else {
                drawingStateRef.current.activeShape = {
                  id: crypto.randomUUID(),
                  kind: "circle",
                  tool: "circle",
                  size: brushSize,
                  opacity: brushOpacity,
                  color: brushColor,
                  center: anchor,
                  radius: Math.max(0.01, 0),
                };
              }

              transientOpsRef.current = [
                { noteKey, op: drawingStateRef.current.activeShape! },
              ];
              if (requestDrawRef.current) {
                cancelAnimationFrame(requestDrawRef.current);
              }
              requestDrawRef.current = requestAnimationFrame(drawInk);
            }
          }}
          onPointerMove={(e) => {
            const g = gridRef.current;
            const canvas = inkCanvasRef.current;
            if (!g || !canvas) return;
            if (!drawingStateRef.current.pointerDown) return;

            e.preventDefault();

            const rect = canvas.getBoundingClientRect();
            const localX = e.clientX - rect.left;
            const localY = e.clientY - rect.top;

            const state = drawingStateRef.current;
            const noteKey = state.activeNoteKey;
            if (!noteKey) return;

            const p = getPointInNoteNormalized(localX, localY, noteKey);

            if (state.kind === "stroke") {
              const active = state.activeStroke as Operation | null;
              if (!active || active.kind !== "stroke") return;

              // Split strokes when leaving the sticky note area:
              const nk = getNoteKeyFromLocal(localX, localY);
              if (nk && nk !== noteKey) {
                state.activeNoteKey = nk;
                const newOp: Operation = {
                  id: crypto.randomUUID(),
                  kind: "stroke",
                  tool: active.tool,
                  size: active.size,
                  opacity: active.opacity,
                  color: active.tool === "eraser" ? undefined : active.color,
                  points: [p, p],
                };
                state.activeStroke = newOp;
                // Replace all transient ops with: keep finished ones, then add active.
                // Keep currently finished ops by filtering out any previous active stroke on a different note.
                transientOpsRef.current = transientOpsRef.current.filter(
                  (it) => it.noteKey !== nk
                );
                transientOpsRef.current.push({ noteKey: nk, op: newOp });
                if (requestDrawRef.current) {
                  cancelAnimationFrame(requestDrawRef.current);
                }
                requestDrawRef.current = requestAnimationFrame(drawInk);
                return;
              }

              // Simple point decimation: avoid tiny segments.
              const points = active.points;
              const last = points[points.length - 1];
              const dx = p.x - last.x;
              const dy = p.y - last.y;
              if (dx * dx + dy * dy < 0.00002) return;
              points.push(p);
              active.points = points;

              if (requestDrawRef.current) {
                cancelAnimationFrame(requestDrawRef.current);
              }
              requestDrawRef.current = requestAnimationFrame(drawInk);
            } else if (state.kind === "shape") {
              const activeShape = state.activeShape as Operation | null;
              if (!activeShape) return;
              if (activeShape.kind === "line") {
                activeShape.b = p;
              } else if (activeShape.kind === "rect") {
                activeShape.b = p;
              } else if (activeShape.kind === "circle") {
                const anchor = state.shapeAnchor ?? activeShape.center;
                const dx = p.x - anchor.x;
                const dy = p.y - anchor.y;
                const dist = Math.sqrt(dx * dx + dy * dy);
                activeShape.radius = Math.max(0.005, dist);
              }

              if (requestDrawRef.current) {
                cancelAnimationFrame(requestDrawRef.current);
              }
              requestDrawRef.current = requestAnimationFrame(drawInk);
            }
          }}
          onPointerUp={(e) => {
            const canvas = inkCanvasRef.current;
            if (!canvas) return;
            if (e.button !== 0) return;
            const state = drawingStateRef.current;
            if (!state.pointerDown) return;
            state.pointerDown = false;

            // Commit transient ops.
            const commit = transientOpsRef.current.slice();
            transientOpsRef.current = [];
            drawingStateRef.current.activeStroke = null;
            drawingStateRef.current.activeShape = null;

            if (commit.length) onCommitOperations(commit);
            if (requestDrawRef.current) {
              cancelAnimationFrame(requestDrawRef.current);
            }
            requestDrawRef.current = requestAnimationFrame(drawInk);
          }}
          onPointerCancel={() => {
            drawingStateRef.current.pointerDown = false;
            drawingStateRef.current.activeStroke = null;
            drawingStateRef.current.activeShape = null;
            transientOpsRef.current = [];
            if (requestDrawRef.current) {
              cancelAnimationFrame(requestDrawRef.current);
            }
            requestDrawRef.current = requestAnimationFrame(drawInk);
          }}
          aria-label="Sticky note drawing canvas"
        />
      </div>
    </div>
  );
}

