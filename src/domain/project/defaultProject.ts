import { nanoid } from "nanoid";
import type { StickyAnimationProject } from "./projectTypes";
import { noteKey } from "./projectTypes";

export function makeDefaultProject(opts?: {
  name?: string;
  rows?: number;
  cols?: number;
  fps?: number;
  frameCount?: number;
}): StickyAnimationProject {
  const now = new Date().toISOString();
  const rows = opts?.rows ?? 1;
  const cols = opts?.cols ?? 1;
  const fps = opts?.fps ?? 30;
  const frameCount = opts?.frameCount ?? 8;

  const timeline = {
    fps,
    loop: true,
    onionSkin: {
      enabled: false,
      prevAlpha: 0.18,
      nextAlpha: 0.12,
    },
  };

  const project: StickyAnimationProject = {
    schemaVersion: 1,
    projectId: nanoid(),
    meta: {
      name: opts?.name ?? "thestickyanimation.io",
      createdAt: now,
      updatedAt: now,
    },
    settings: {
      grid: {
        rows,
        cols,
        gapPx: 0,
      },
    },
    timeline,
    frames: Array.from({ length: frameCount }).map(() => ({
      id: nanoid(),
      durationFrames: 1,
      notes: {},
    })),
    assets: { byId: {} },
  };

  // Ensure a deterministic-looking first frame size for export/edit UI later.
  // (No content by default; notes are stored sparsely.)
  void noteKey(0, 0);

  return project;
}

