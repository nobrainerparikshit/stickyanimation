"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { StickyAnimationProject, ToolType } from "@/domain/project/projectTypes";
import { saveProject, deleteProject } from "@/storage/projectRepo";
import { StickyNoteGridCanvas } from "@/components/studio/StickyNoteGridCanvas";
import {
  useCanUndoRedo,
  useProject,
  useStudioStore,
} from "@/state/studioStore";
import { validateProject } from "@/domain/project/projectSchema";
import { exportProjectMedia } from "@/utils/exporter";

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

function slugify(input: string) {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-")
    .slice(0, 64) || "project";
}

function makeDownloadName(project: StickyAnimationProject, ext: string) {
  const base = slugify(project.meta.name || "project");
  return `${base}-${project.projectId}.${ext}`;
}

export function StudioEditor({ initialProject }: { initialProject: StickyAnimationProject }) {
  const actions = useStudioStore((s) => s.actions);
  const project = useProject();
  const viewProject = project ?? initialProject;
  const selectedFrameIndex = useStudioStore((s) => s.selectedFrameIndex);
  const playing = useStudioStore((s) => s.playing);
  const playheadTick = useStudioStore((s) => s.playheadTick);
  const activeTool = useStudioStore((s) => s.activeTool);
  const exportState = useStudioStore((s) => s.export);

  // Brush settings.
  const brushColor = useStudioStore((s) => s.brushColor);
  const brushSize = useStudioStore((s) => s.brushSize);
  const brushOpacity = useStudioStore((s) => s.brushOpacity);
  const { canUndo, canRedo } = useCanUndoRedo();

  const saveTimerRef = useRef<number | null>(null);
  const playheadTickRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [ioMessage, setIoMessage] = useState<string | null>(null);
  const [initialized, setInitialized] = useState(false);

  // Initialize store from the loaded project.
  useEffect(() => {
    actions.setProject(initialProject);
    setInitialized(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialProject.projectId]);

  useEffect(() => {
    playheadTickRef.current = playheadTick;
  }, [playheadTick]);

  // Autosave (debounced).
  useEffect(() => {
    if (!project) return;
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(async () => {
      try {
        // Persist with fresh updatedAt, but keep local state stable
        // to avoid save->state->save loops.
        const nextForSave: StickyAnimationProject = {
          ...project,
          meta: { ...project.meta, updatedAt: new Date().toISOString() },
        };
        await saveProject(nextForSave);
      } catch {
        // Intentionally keep silent in milestone 1.
      }
    }, 750);
    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, [project]);

  function totalTimelineTicks() {
    return Math.max(
      1,
      viewProject.frames.reduce((acc, f) => acc + Math.max(1, f.durationFrames), 0)
    );
  }

  function tickToFrameIndex(tick: number) {
    const total = totalTimelineTicks();
    const t = ((Math.floor(tick) % total) + total) % total;
    let cur = 0;
    for (let i = 0; i < viewProject.frames.length; i++) {
      const d = Math.max(1, viewProject.frames[i]!.durationFrames);
      if (t < cur + d) return i;
      cur += d;
    }
    return Math.max(0, viewProject.frames.length - 1);
  }

  function resolveBackgroundColor() {
    const value = getComputedStyle(document.documentElement).getPropertyValue("--background");
    const cleaned = value?.trim();
    return cleaned && cleaned.length ? cleaned : "#07070a";
  }

  const handleExportJson = useCallback(() => {
    try {
      const blob = new Blob([JSON.stringify(viewProject, null, 2)], { type: "application/json" });
      const name = makeDownloadName(viewProject, "json");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      setIoMessage(`Exported ${name}`);
    } catch (e) {
      setIoMessage(e instanceof Error ? e.message : "Failed to export JSON");
    }
  }, [viewProject]);

  async function handleImportJson(file: File) {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const validated = validateProject(parsed);
    if (!validated.success) {
      throw new Error("Invalid project JSON");
    }
    const confirmed = window.confirm("Replace the current project with the imported JSON?");
    if (!confirmed) return;
    const next = {
      ...validated.data,
      meta: {
        ...validated.data.meta,
        updatedAt: new Date().toISOString(),
      },
    };
    actions.setProject(next);
    await saveProject(next);
    setIoMessage(`Imported ${file.name}`);
  }

  async function startMediaExport() {
    try {
      actions.setPlaying(false);
      actions.setExportError(null);
      actions.setExportProgress(0);
      actions.setExportInProgress(true);

      const background = resolveBackgroundColor();
      const blob = await exportProjectMedia(viewProject, {
        format: exportState.format,
        scale: exportState.scale,
        background,
        onProgress: (p) => actions.setExportProgress(p),
      });
      const ext =
        exportState.format === "pngSequence"
          ? "zip"
          : exportState.format === "gif"
            ? "gif"
            : exportState.format === "mp4"
              ? "mp4"
              : "webm";
      const name = makeDownloadName(viewProject, ext);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      setIoMessage(`Exported ${name}`);
      actions.setExportInProgress(false);
      actions.setExportOpen(false);
      actions.setExportProgress(0);
    } catch (e) {
      actions.setExportInProgress(false);
      const msg = e instanceof Error ? e.message : "Export failed";
      actions.setExportError(msg);
    }
  }

  // Playback loop (honors per-frame durationFrames).
  useEffect(() => {
    if (!playing) return;
    const fps = clamp(viewProject.timeline.fps, 1, 240);
    const stepMs = 1000 / fps;
    let last = performance.now();
    let acc = 0;
    let raf = 0;

    const tick = (t: number) => {
      raf = requestAnimationFrame(tick);
      const dt = t - last;
      last = t;
      acc += dt;
      if (acc < stepMs) return;
      const steps = Math.floor(acc / stepMs);
      acc -= steps * stepMs;
      const nextTick = playheadTickRef.current + steps;
      const total = totalTimelineTicks();
      const wrapped = viewProject.timeline.loop ? ((nextTick % total) + total) % total : clamp(nextTick, 0, total - 1);
      playheadTickRef.current = wrapped;
      actions.setPlayheadTick(wrapped);
      actions.setSelectedFrameIndex(tickToFrameIndex(wrapped));
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // totalTimelineTicks/tickToFrameIndex are stable enough here; including them
    // would cause unnecessary effect churn during edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actions, playing, viewProject.frames, viewProject.timeline.fps, viewProject.timeline.loop]);

  // Keyboard shortcuts (undo/redo).
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || target.isContentEditable) return;
      }
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      const shift = e.shiftKey;
      if (e.key.toLowerCase() === "z" && !shift) {
        e.preventDefault();
        actions.undo();
      } else if ((e.key.toLowerCase() === "z" && shift) || e.key.toLowerCase() === "y") {
        e.preventDefault();
        actions.redo();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [actions]);

  const frameCount = viewProject.frames.length;

  const canDelete = frameCount > 1;

  const topBar = useMemo(() => {
    return (
      <div className="h-14 rounded-2xl border border-[rgba(255,255,255,0.10)] bg-[rgba(255,255,255,0.03)] px-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <button
            className="h-9 px-3 rounded-xl bg-[rgba(255,255,255,0.06)] border border-[rgba(255,255,255,0.10)] hover:border-[rgba(255,255,255,0.20)] transition-colors text-sm"
            onClick={() => actions.setPlaying(!playing)}
          >
            {playing ? "Pause" : "Play"}
          </button>

          <div className="flex items-center gap-2 text-sm opacity-80">
            <span className="hidden sm:inline">FPS</span>
            <select
              className="h-9 rounded-xl bg-[rgba(0,0,0,0.18)] border border-[rgba(255,255,255,0.10)] px-3 text-sm"
              value={viewProject.timeline.fps}
              onChange={(e) => {
                const fps = Number(e.target.value);
                actions.patchProject((p) => ({
                  ...p,
                  timeline: { ...p.timeline, fps },
                }));
              }}
            >
              {[30, 60, 12, 24, 18].map((fps) => (
                <option key={fps} value={fps}>
                  {fps}
                </option>
              ))}
            </select>
          </div>

          <button
            className={`h-9 px-3 rounded-xl border transition-colors text-sm ${
              canUndo
                ? "bg-[rgba(255,255,255,0.06)] border-[rgba(255,255,255,0.10)] hover:border-[rgba(255,255,255,0.20)]"
                : "bg-[rgba(255,255,255,0.03)] border-[rgba(255,255,255,0.06)] opacity-50 cursor-not-allowed"
            }`}
            onClick={() => actions.undo()}
            disabled={!canUndo}
            title="Undo (Ctrl+Z)"
          >
            Undo
          </button>
          <button
            className={`h-9 px-3 rounded-xl border transition-colors text-sm ${
              canRedo
                ? "bg-[rgba(255,255,255,0.06)] border-[rgba(255,255,255,0.10)] hover:border-[rgba(255,255,255,0.20)]"
                : "bg-[rgba(255,255,255,0.03)] border-[rgba(255,255,255,0.06)] opacity-50 cursor-not-allowed"
            }`}
            onClick={() => actions.redo()}
            disabled={!canRedo}
            title="Redo (Ctrl+Shift+Z)"
          >
            Redo
          </button>

          <div className="flex items-center gap-2">
            <label className="flex items-center gap-2 text-sm opacity-80 select-none">
              <input
                type="checkbox"
                checked={viewProject.timeline.onionSkin.enabled}
                onChange={(e) => actions.setOnionSkin(e.target.checked)}
              />
              Onion
            </label>
            <div className="hidden md:flex items-center gap-1 text-[11px] opacity-75">
              <span>Prev</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={viewProject.timeline.onionSkin.prevAlpha}
                onChange={(e) => actions.setOnionAlphas(Number(e.target.value), viewProject.timeline.onionSkin.nextAlpha)}
              />
              <span>Next</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={viewProject.timeline.onionSkin.nextAlpha}
                onChange={(e) => actions.setOnionAlphas(viewProject.timeline.onionSkin.prevAlpha, Number(e.target.value))}
              />
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            className="h-9 px-3 rounded-xl border border-[rgba(255,255,255,0.10)] bg-[rgba(255,255,255,0.04)] hover:border-[rgba(255,255,255,0.18)] transition-colors text-sm"
            onClick={() => fileInputRef.current?.click()}
            title="Import project JSON"
          >
            Import JSON
          </button>
          <button
            className="h-9 px-3 rounded-xl border border-[rgba(255,255,255,0.10)] bg-[rgba(255,255,255,0.04)] hover:border-[rgba(255,255,255,0.18)] transition-colors text-sm"
            onClick={handleExportJson}
            title="Export project JSON"
          >
            Export JSON
          </button>
          <button
            className="h-9 px-3 rounded-xl bg-[rgba(255,255,255,0.08)] border border-[rgba(255,255,255,0.18)] hover:border-[rgba(255,255,255,0.26)] transition-colors text-sm"
            onClick={() => actions.setExportOpen(true)}
            title="Export media"
          >
            Export
          </button>
          <div className="text-sm opacity-70">
            Frame <span className="font-medium opacity-90">{selectedFrameIndex + 1}</span> /{" "}
            <span className="font-medium opacity-90">{frameCount}</span>
          </div>
        </div>
      </div>
    );
  }, [
    actions,
    canRedo,
    canUndo,
    frameCount,
    playing,
    viewProject.timeline.fps,
    viewProject.timeline.onionSkin.enabled,
    viewProject.timeline.onionSkin.nextAlpha,
    viewProject.timeline.onionSkin.prevAlpha,
    selectedFrameIndex,
    handleExportJson,
  ]);

  if (!initialized || !project) {
    return (
      <div className="min-h-screen px-4 sm:px-6 py-5 bg-[radial-gradient(1200px_700px_at_20%_0%,rgba(120,120,255,0.16),transparent),radial-gradient(900px_600px_at_80%_10%,rgba(255,200,120,0.10),transparent),var(--background)] flex items-center justify-center">
        <div className="rounded-2xl border border-[rgba(255,255,255,0.10)] bg-[rgba(255,255,255,0.03)] p-6">
          <div className="font-medium">Loading project…</div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen px-4 sm:px-6 py-5 bg-[radial-gradient(1200px_700px_at_20%_0%,rgba(120,120,255,0.10),transparent),radial-gradient(900px_600px_at_80%_10%,rgba(255,200,120,0.08),transparent),linear-gradient(180deg,#0c0c12,#0a0a0f)] text-white transition-colors duration-500">
      <div className="max-w-7xl mx-auto">
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json"
          className="hidden"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            try {
              await handleImportJson(file);
            } catch (err) {
              const msg = err instanceof Error ? err.message : "Import failed";
              setIoMessage(msg);
            } finally {
              e.target.value = "";
            }
          }}
        />

        {topBar}

        <div className="mt-3 grid grid-cols-[260px_1fr] gap-3 h-[calc(100vh-110px-24px)] min-h-[520px]">
          <aside className="rounded-2xl border border-white/10 bg-white/5 backdrop-blur-sm p-3 overflow-hidden shadow-[0_10px_30px_rgba(0,0,0,0.35)] transition-all">
            <div className="text-xs opacity-70 uppercase tracking-wider px-2">
              Tools
            </div>

            <div className="mt-2 grid grid-cols-2 gap-2">
              {(
                [
                  ["pen", "Pen"],
                  ["pencil", "Pencil"],
                  ["marker", "Marker"],
                  ["eraser", "Eraser"],
                  ["line", "Line"],
                  ["rect", "Rect"],
                  ["circle", "Circle"],
                ] as Array<[ToolType, string]>
              ).map(([tool, label]) => (
                <button
                  key={tool}
                  className={`h-10 rounded-xl border transition-colors text-sm ${
                    activeTool === tool
                      ? "bg-[rgba(255,255,255,0.10)] border-[rgba(255,255,255,0.22)]"
                      : "bg-[rgba(255,255,255,0.04)] border-[rgba(255,255,255,0.10)] hover:border-[rgba(255,255,255,0.18)]"
                  }`}
                  onClick={() => actions.setActiveTool(tool)}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="mt-4 border-t border-[rgba(255,255,255,0.10)] pt-4">
              <div className="text-xs opacity-70 uppercase tracking-wider px-2">
                Brush
              </div>

              <div className="mt-3 px-2">
                <div className="flex items-center justify-between gap-3">
                  <label className="text-xs opacity-80">Color</label>
                  <input
                    type="color"
                    value={brushColor}
                    onChange={(e) => actions.setBrushColor(e.target.value)}
                    className="w-10 h-8 rounded-lg bg-transparent border border-[rgba(255,255,255,0.18)]"
                  />
                </div>

                <div className="mt-3">
                  <div className="flex items-center justify-between">
                    <label className="text-xs opacity-80">Size</label>
                    <div className="text-xs opacity-70">{Math.round(brushSize * 100)}%</div>
                  </div>
                  <input
                    type="range"
                    min={0.015}
                    max={0.12}
                    step={0.001}
                    value={brushSize}
                    onChange={(e) => actions.setBrushSize(Number(e.target.value))}
                    className="w-full mt-2"
                  />
                </div>

                <div className="mt-3">
                  <div className="flex items-center justify-between">
                    <label className="text-xs opacity-80">Opacity</label>
                    <div className="text-xs opacity-70">{Math.round(brushOpacity * 100)}%</div>
                  </div>
                  <input
                    type="range"
                    min={0.1}
                    max={1}
                    step={0.01}
                    value={brushOpacity}
                    onChange={(e) => actions.setBrushOpacity(Number(e.target.value))}
                    className="w-full mt-2"
                  />
                </div>
              </div>
            </div>

            <div className="mt-4 border-t border-[rgba(255,255,255,0.10)] pt-4 px-2">
              <div className="text-xs opacity-70 uppercase tracking-wider">
                Page actions
              </div>

              <div className="mt-3 flex flex-col gap-2">
                <button
                  className="h-10 rounded-xl border border-[rgba(255,255,255,0.10)] bg-[rgba(255,255,255,0.04)] hover:border-[rgba(255,255,255,0.18)] transition-colors text-sm"
                  onClick={() => {
                    actions.clearFrame(selectedFrameIndex);
                  }}
                >
                  Clear frame
                </button>
                <button
                  className="h-10 rounded-xl border border-[rgba(255,255,255,0.10)] bg-[rgba(255,255,255,0.04)] hover:border-[rgba(255,255,255,0.18)] transition-colors text-sm"
                  onClick={async () => {
                    if (!confirm("Delete this project?")) return;
                    await deleteProject(project.projectId);
                    window.location.href = "/studio";
                  }}
                >
                  Delete project
                </button>
              </div>
            </div>
          </aside>

          <main className="rounded-2xl border border-white/10 bg-white/5 backdrop-blur-sm overflow-hidden p-3 flex flex-col shadow-[0_18px_40px_rgba(0,0,0,0.35)] transition-all">
            <div className="flex items-center justify-between px-1">
              <div className="text-sm opacity-80">
                {viewProject.meta.name}{" "}
                <span className="opacity-60">· Single page</span>
              </div>
              <div className="text-xs opacity-60">
                Tool: <span className="opacity-90">{activeTool}</span>
              </div>
            </div>

            <div className="flex-1 mt-3 rounded-2xl border border-white/10 bg-[rgba(0,0,0,0.22)] overflow-hidden shadow-inner">
              <StickyNoteGridCanvas
                project={project}
                frameIndex={selectedFrameIndex}
                activeTool={activeTool}
                brushColor={brushColor}
                brushSize={brushSize}
                brushOpacity={brushOpacity}
                onionEnabled={viewProject.timeline.onionSkin.enabled}
                onionPrevAlpha={viewProject.timeline.onionSkin.prevAlpha}
                onionNextAlpha={viewProject.timeline.onionSkin.nextAlpha}
                onCommitOperations={(commits) => {
                  actions.commitOperations(selectedFrameIndex, commits);
                }}
                onDrawingStart={() => actions.setPlaying(false)}
              />
            </div>
          </main>
        </div>

        <div className="mt-3 rounded-2xl border border-[rgba(255,255,255,0.10)] bg-[rgba(255,255,255,0.02)] p-3">
          <div className="flex items-center justify-between gap-3">
            <div className="text-xs opacity-70 uppercase tracking-wider px-1">
              Timeline
            </div>
            <div className="flex gap-2">
              <button
                className="h-9 px-3 rounded-xl border border-[rgba(255,255,255,0.10)] bg-[rgba(255,255,255,0.04)] hover:border-[rgba(255,255,255,0.18)] transition-colors text-sm"
                onClick={() => {
                  actions.addFrameAfter(selectedFrameIndex);
                }}
              >
                Add Page
              </button>
              <button
                className="h-9 px-3 rounded-xl border border-[rgba(255,255,255,0.10)] bg-[rgba(255,255,255,0.04)] hover:border-[rgba(255,255,255,0.18)] transition-colors text-sm"
                onClick={() => {
                  actions.duplicateFrame(selectedFrameIndex);
                }}
              >
                Duplicate
              </button>
              <button
                className="h-9 px-3 rounded-xl border border-[rgba(255,255,255,0.10)] bg-[rgba(255,255,255,0.04)] hover:border-[rgba(255,255,255,0.18)] transition-colors text-sm"
                onClick={() => {
                  if (!canDelete) return;
                  actions.deleteFrame(selectedFrameIndex);
                }}
              >
                Delete
              </button>
            </div>
          </div>

          <div className="mt-3 px-1">
            <input
              type="range"
              min={0}
              max={Math.max(0, totalTimelineTicks() - 1)}
              step={1}
              value={playheadTick}
              onChange={(e) => {
                const tick = Number(e.target.value);
                actions.setPlaying(false);
                actions.setPlayheadTick(tick);
                actions.setSelectedFrameIndex(tickToFrameIndex(tick));
              }}
              className="w-full"
              aria-label="Timeline scrub"
            />
          </div>

          <div className="mt-3 flex items-center gap-2 overflow-x-auto pb-1">
            {project.frames.map((f, i) => {
              const selected = i === selectedFrameIndex;
              return (
                <div key={f.id} className="flex items-center gap-2">
                  <div
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData("text/plain", String(i));
                      e.dataTransfer.effectAllowed = "move";
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = "move";
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      const from = Number(e.dataTransfer.getData("text/plain"));
                      if (!Number.isFinite(from)) return;
                      actions.reorderFrame(from, i);
                    }}
                  >
                    <button
                      onClick={() => {
                        actions.setSelectedFrameIndex(i);
                      }}
                      className={`w-24 h-16 rounded-xl border transition-colors flex flex-col items-center justify-center gap-1 ${
                        selected
                          ? "bg-[rgba(255,255,255,0.10)] border-[rgba(255,255,255,0.24)]"
                          : "bg-[rgba(255,255,255,0.03)] border-[rgba(255,255,255,0.10)] hover:border-[rgba(255,255,255,0.18)]"
                      }`}
                      title={`Frame ${i + 1} (drag to reorder)`}
                    >
                      <div className="text-xs opacity-80">#{i + 1}</div>
                      <div className="text-[10px] opacity-60">dur</div>
                      <input
                        type="number"
                        min={1}
                        max={240}
                        value={f.durationFrames}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => actions.setFrameDuration(i, Number(e.target.value))}
                        className="w-14 h-6 text-center rounded-lg bg-[rgba(0,0,0,0.18)] border border-[rgba(255,255,255,0.10)] text-xs"
                        aria-label={`Duration for frame ${i + 1}`}
                      />
                    </button>
                  </div>
                  {i === selectedFrameIndex && project.frames.length > 1 ? (
                    <div className="flex flex-col">
                      <button
                        className="w-8 h-7 rounded-lg border border-[rgba(255,255,255,0.10)] bg-[rgba(255,255,255,0.04)] hover:border-[rgba(255,255,255,0.18)] transition-colors text-xs"
                        onClick={() => {
                          if (i === 0) return;
                          actions.reorderFrame(i, i - 1);
                        }}
                        title="Move left"
                      >
                        ↑
                      </button>
                      <button
                        className="w-8 h-7 rounded-lg border border-[rgba(255,255,255,0.10)] bg-[rgba(255,255,255,0.04)] hover:border-[rgba(255,255,255,0.18)] transition-colors text-xs mt-1"
                        onClick={() => {
                          if (i === project.frames.length - 1) return;
                          actions.reorderFrame(i, i + 1);
                        }}
                        title="Move right"
                      >
                        ↓
                      </button>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>

        {ioMessage ? (
          <div className="mt-2 text-xs opacity-70">{ioMessage}</div>
        ) : null}
      </div>

      {exportState.open ? (
        <div className="fixed inset-0 z-20 bg-black/50 backdrop-blur-sm flex items-center justify-center px-4">
          <div className="w-full max-w-md rounded-2xl border border-[rgba(255,255,255,0.12)] bg-[rgba(18,18,24,0.92)] p-5 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-lg font-medium">Export media</div>
                <div className="text-sm opacity-70 mt-1">
                  Render frames at 1024px base with scale {exportState.scale.toFixed(2)}x
                </div>
              </div>
              <button
                className="text-sm opacity-70 hover:opacity-100"
                onClick={() => actions.setExportOpen(false)}
                aria-label="Close"
              >
                ✕
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <div className="text-xs opacity-70 uppercase tracking-wider">Format</div>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {(["gif", "mp4", "webm", "pngSequence"] as const).map((fmt) => (
                    <button
                      key={fmt}
                      className={`h-10 rounded-xl border text-sm transition-colors ${
                        exportState.format === fmt
                          ? "bg-[rgba(255,255,255,0.10)] border-[rgba(255,255,255,0.22)]"
                          : "bg-[rgba(255,255,255,0.04)] border-[rgba(255,255,255,0.12)] hover:border-[rgba(255,255,255,0.18)]"
                      }`}
                      onClick={() => actions.setExportFormat(fmt)}
                      disabled={exportState.inProgress}
                    >
                      {fmt === "pngSequence" ? "PNG Zip" : fmt.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs opacity-70 uppercase tracking-wider">
                  <span>Scale</span>
                  <span className="opacity-80">{exportState.scale.toFixed(2)}x</span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={3}
                  step={0.1}
                  value={exportState.scale}
                  onChange={(e) => actions.setExportScale(Number(e.target.value))}
                  disabled={exportState.inProgress}
                  className="w-full mt-2"
                />
              </div>

              {exportState.inProgress ? (
                <div className="mt-2">
                  <div className="text-xs opacity-80 mb-1">Working… {Math.round(exportState.progress * 100)}%</div>
                  <div className="h-2 rounded-full bg-[rgba(255,255,255,0.08)] overflow-hidden">
                    <div
                      className="h-full bg-[rgba(255,255,255,0.8)] transition-all"
                      style={{ width: `${Math.round(exportState.progress * 100)}%` }}
                    />
                  </div>
                </div>
              ) : null}

              {exportState.error ? (
                <div className="text-sm text-red-300">{exportState.error}</div>
              ) : null}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  className="h-10 px-4 rounded-xl border border-[rgba(255,255,255,0.12)] bg-[rgba(255,255,255,0.04)] hover:border-[rgba(255,255,255,0.18)] text-sm"
                  onClick={() => actions.setExportOpen(false)}
                  disabled={exportState.inProgress}
                >
                  Cancel
                </button>
                <button
                  className="h-10 px-4 rounded-xl bg-[rgba(255,255,255,0.14)] border border-[rgba(255,255,255,0.16)] hover:border-[rgba(255,255,255,0.26)] text-sm"
                  onClick={() => {
                    if (!exportState.inProgress) void startMediaExport();
                  }}
                  disabled={exportState.inProgress}
                >
                  {exportState.inProgress ? "Exporting…" : "Start export"}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

