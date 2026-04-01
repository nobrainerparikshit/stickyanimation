"use client";

import { create } from "zustand";
import type { StickyAnimationProject, ToolType, Operation } from "@/domain/project/projectTypes";
import { makeHistory, pushPresent, undo, redo, canUndo, canRedo, type HistoryState } from "./history";

export type ExportFormat = "pngSequence" | "gif" | "mp4" | "webm";

export type StudioState = {
  history: HistoryState<StickyAnimationProject>;
  selectedFrameIndex: number;
  playing: boolean;
  playheadTick: number;
  activeTool: ToolType;
  brushColor: string;
  brushSize: number;
  brushOpacity: number;

  timeline: {
    scrubFrame: number | null;
  };

  export: {
    open: boolean;
    format: ExportFormat;
    scale: number;
    inProgress: boolean;
    progress: number; // 0..1
    error: string | null;
  };

  actions: {
    setProject: (p: StickyAnimationProject) => void;
    patchProject: (fn: (p: StickyAnimationProject) => StickyAnimationProject) => void;
    undo: () => void;
    redo: () => void;

    setSelectedFrameIndex: (i: number) => void;
    setPlaying: (v: boolean) => void;
    setPlayheadTick: (tick: number) => void;

    setActiveTool: (t: ToolType) => void;
    setBrushColor: (c: string) => void;
    setBrushSize: (s: number) => void;
    setBrushOpacity: (o: number) => void;

    commitOperations: (frameIndex: number, commits: Array<{ noteKey: string; op: Operation }>) => void;
    clearFrame: (frameIndex: number) => void;

    addFrameAfter: (index: number) => void;
    deleteFrame: (index: number) => void;
    duplicateFrame: (index: number) => void;
    reorderFrame: (from: number, to: number) => void;
    setFrameDuration: (index: number, durationFrames: number) => void;

    setOnionSkin: (enabled: boolean) => void;
    setOnionAlphas: (prevAlpha: number, nextAlpha: number) => void;

    setExportOpen: (open: boolean) => void;
    setExportFormat: (format: ExportFormat) => void;
    setExportScale: (scale: number) => void;
    setExportProgress: (progress: number) => void;
    setExportInProgress: (inProgress: boolean) => void;
    setExportError: (error: string | null) => void;
  };
};

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

function frameStartTick(p: StickyAnimationProject, frameIndex: number) {
  const idx = clamp(frameIndex, 0, p.frames.length - 1);
  let acc = 0;
  for (let i = 0; i < idx; i++) {
    acc += Math.max(1, p.frames[i]!.durationFrames);
  }
  return acc;
}

function moveItem<T>(arr: T[], from: number, to: number) {
  const next = arr.slice();
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

export const useStudioStore = create<StudioState>((set) => ({
  history: makeHistory(null as unknown as StickyAnimationProject),
  selectedFrameIndex: 0,
  playing: false,
  playheadTick: 0,
  activeTool: "pen",
  brushColor: "#111111",
  brushSize: 0.055,
  brushOpacity: 1,
  timeline: { scrubFrame: null },
  export: {
    open: false,
    format: "gif",
    scale: 1,
    inProgress: false,
    progress: 0,
    error: null,
  },
  actions: {
    setProject: (p) =>
      set({
        history: makeHistory(p),
        selectedFrameIndex: 0,
        playing: false,
        playheadTick: 0,
      }),
    patchProject: (fn) =>
      set((s) => {
        const next = fn(s.history.present);
        return { history: pushPresent(s.history, next) };
      }),
    undo: () =>
      set((s) => {
        const next = undo(s.history);
        const idx = clamp(s.selectedFrameIndex, 0, next.present.frames.length - 1);
        return { history: next, selectedFrameIndex: idx };
      }),
    redo: () =>
      set((s) => {
        const next = redo(s.history);
        const idx = clamp(s.selectedFrameIndex, 0, next.present.frames.length - 1);
        return { history: next, selectedFrameIndex: idx };
      }),

    setSelectedFrameIndex: (i) =>
      set((s) => {
        const idx = clamp(i, 0, s.history.present.frames.length - 1);
        const playheadTick = frameStartTick(s.history.present, idx);
        return { selectedFrameIndex: idx, playheadTick };
      }),
    setPlaying: (v) => set({ playing: v }),
    setPlayheadTick: (tick) =>
      set((s) => {
        const total = Math.max(
          1,
          s.history.present.frames.reduce((acc, f) => acc + Math.max(1, f.durationFrames), 0)
        );
        const nextTick = ((Math.floor(tick) % total) + total) % total;
        return { playheadTick: nextTick };
      }),

    setActiveTool: (t) => set({ activeTool: t }),
    setBrushColor: (c) => set({ brushColor: c }),
    setBrushSize: (s) => set({ brushSize: s }),
    setBrushOpacity: (o) => set({ brushOpacity: o }),

    commitOperations: (frameIndex, commits) =>
      set((s) => {
        if (!commits.length) return s;
        const p = s.history.present;
        const frames = p.frames.slice();
        const f = frames[frameIndex];
        if (!f) return s;
        const nextNotes = { ...f.notes };
        for (const { noteKey, op } of commits) {
          const existing = nextNotes[noteKey];
          if (!existing) nextNotes[noteKey] = { ops: [op] };
          else nextNotes[noteKey] = { ops: existing.ops.concat(op) };
        }
        frames[frameIndex] = { ...f, notes: nextNotes };
        const next: StickyAnimationProject = { ...p, frames };
        return { history: pushPresent(s.history, next) };
      }),

    clearFrame: (frameIndex) =>
      set((s) => {
        const p = s.history.present;
        const frames = p.frames.slice();
        const f = frames[frameIndex];
        if (!f) return s;
        frames[frameIndex] = { ...f, notes: {} };
        return { history: pushPresent(s.history, { ...p, frames }) };
      }),

    addFrameAfter: (index) =>
      set((s) => {
        const p = s.history.present;
        const idx = clamp(index + 1, 0, p.frames.length);
        const frames = p.frames.slice();
        frames.splice(idx, 0, { id: crypto.randomUUID(), durationFrames: 1, notes: {} });
        return {
          history: pushPresent(s.history, { ...p, frames }),
          selectedFrameIndex: idx,
        };
      }),
    deleteFrame: (index) =>
      set((s) => {
        const p = s.history.present;
        if (p.frames.length <= 1) return s;
        const idx = clamp(index, 0, p.frames.length - 1);
        const frames = p.frames.slice();
        frames.splice(idx, 1);
        const nextIndex = clamp(idx - 1, 0, frames.length - 1);
        return {
          history: pushPresent(s.history, { ...p, frames }),
          selectedFrameIndex: nextIndex,
        };
      }),
    duplicateFrame: (index) =>
      set((s) => {
        const p = s.history.present;
        const idx = clamp(index, 0, p.frames.length - 1);
        const f = p.frames[idx];
        const clone = {
          ...f,
          id: crypto.randomUUID(),
          notes: JSON.parse(JSON.stringify(f.notes)) as typeof f.notes,
        };
        const frames = p.frames.slice();
        frames.splice(idx + 1, 0, clone);
        return {
          history: pushPresent(s.history, { ...p, frames }),
          selectedFrameIndex: idx + 1,
        };
      }),
    reorderFrame: (from, to) =>
      set((s) => {
        const p = s.history.present;
        const a = clamp(from, 0, p.frames.length - 1);
        const b = clamp(to, 0, p.frames.length - 1);
        if (a === b) return s;
        const frames = moveItem(p.frames, a, b);
        const selected = s.selectedFrameIndex;
        let nextSelected = selected;
        if (selected === a) nextSelected = b;
        else if (a < b && selected > a && selected <= b) nextSelected = selected - 1;
        else if (a > b && selected >= b && selected < a) nextSelected = selected + 1;
        const nextPlayheadTick = frameStartTick({ ...p, frames }, nextSelected);
        return {
          history: pushPresent(s.history, { ...p, frames }),
          selectedFrameIndex: nextSelected,
          playheadTick: nextPlayheadTick,
        };
      }),
    setFrameDuration: (index, durationFrames) =>
      set((s) => {
        const p = s.history.present;
        const idx = clamp(index, 0, p.frames.length - 1);
        const f = p.frames[idx];
        if (!f) return s;
        const frames = p.frames.slice();
        frames[idx] = { ...f, durationFrames: clamp(Math.floor(durationFrames), 1, 240) };
        return { history: pushPresent(s.history, { ...p, frames }) };
      }),

    setOnionSkin: (enabled) =>
      set((s) => {
        const p = s.history.present;
        const next = {
          ...p,
          timeline: {
            ...p.timeline,
            onionSkin: { ...p.timeline.onionSkin, enabled },
          },
        };
        return { history: pushPresent(s.history, next) };
      }),
    setOnionAlphas: (prevAlpha, nextAlpha) =>
      set((s) => {
        const p = s.history.present;
        const next = {
          ...p,
          timeline: {
            ...p.timeline,
            onionSkin: {
              ...p.timeline.onionSkin,
              prevAlpha: clamp(prevAlpha, 0, 1),
              nextAlpha: clamp(nextAlpha, 0, 1),
            },
          },
        };
        return { history: pushPresent(s.history, next) };
      }),

    setExportOpen: (open) => set((s) => ({ export: { ...s.export, open } })),
    setExportFormat: (format) => set((s) => ({ export: { ...s.export, format } })),
    setExportScale: (scale) => set((s) => ({ export: { ...s.export, scale: clamp(scale, 0.25, 4) } })),
    setExportProgress: (progress) => set((s) => ({ export: { ...s.export, progress: clamp(progress, 0, 1) } })),
    setExportInProgress: (inProgress) => set((s) => ({ export: { ...s.export, inProgress } })),
    setExportError: (error) => set((s) => ({ export: { ...s.export, error } })),
  },
}));

export function useProject() {
  return useStudioStore((s) => s.history.present);
}

export function useCanUndoRedo() {
  const undoable = useStudioStore((s) => canUndo(s.history));
  const redoable = useStudioStore((s) => canRedo(s.history));
  return { canUndo: undoable, canRedo: redoable };
}

