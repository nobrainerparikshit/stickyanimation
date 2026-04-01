export type NotePoint = {
  /**
   * Normalized local coordinates within a single sticky note.
   * 0..1 for both axes where (0,0) is the note's top-left.
   */
  x: number;
  y: number;
};

export type ToolType =
  | "pen"
  | "pencil"
  | "marker"
  | "eraser"
  | "line"
  | "rect"
  | "circle";

export type StrokeOp = {
  id: string;
  kind: "stroke";
  tool: "pen" | "pencil" | "marker" | "eraser";
  size: number; // normalized to note width (0..1)
  opacity: number; // 0..1
  color?: string; // draw tools only
  points: NotePoint[]; // min 2 points
};

export type LineOp = {
  id: string;
  kind: "line";
  tool: "line";
  size: number; // normalized
  opacity: number; // 0..1
  color: string;
  a: NotePoint;
  b: NotePoint;
};

export type RectOp = {
  id: string;
  kind: "rect";
  tool: "rect";
  size: number; // normalized border/edge width
  opacity: number; // 0..1
  color: string;
  a: NotePoint; // corner
  b: NotePoint; // opposite corner
};

export type CircleOp = {
  id: string;
  kind: "circle";
  tool: "circle";
  size: number; // normalized stroke width
  opacity: number; // 0..1
  color: string;
  center: NotePoint;
  radius: number; // normalized (0..~0.707)
};

export type Operation = StrokeOp | LineOp | RectOp | CircleOp;

export type NoteDrawing = {
  ops: Operation[];
};

export type Frame = {
  id: string;
  /**
   * Timeline time-step duration (in "frames").
   * Playback maps global time -> frame index by cumulative duration.
   */
  durationFrames: number;
  /**
   * Only store notes that have content. Keys are `${row}:${col}`.
   */
  notes: Record<string, NoteDrawing>;
};

export type TimelineSettings = {
  fps: number;
  loop: boolean;
  onionSkin: {
    enabled: boolean;
    prevAlpha: number;
    nextAlpha: number;
  };
};

export type ProjectGridSettings = {
  rows: number;
  cols: number;
  gapPx: number; // sticky spacing in render pixels (responsive scaling handles actual size)
};

export type StickyAnimationProject = {
  schemaVersion: number;
  projectId: string;
  meta: {
    name: string;
    createdAt: string; // ISO
    updatedAt: string; // ISO
  };
  settings: {
    grid: ProjectGridSettings;
  };
  timeline: TimelineSettings;
  frames: Frame[];
  assets: {
    byId: Record<string, unknown>;
  };
};

export function noteKey(row: number, col: number) {
  return `${row}:${col}`;
}

export function parseNoteKey(key: string) {
  const [r, c] = key.split(":");
  return { row: Number(r), col: Number(c) };
}

