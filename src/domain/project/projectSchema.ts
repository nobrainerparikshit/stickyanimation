import { z } from "zod";
import type { TimelineSettings, StickyAnimationProject } from "./projectTypes";
import { noteKey } from "./projectTypes";

const pointSchema = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
});

const strokeOpSchema = z.object({
  id: z.string().min(1),
  kind: z.literal("stroke"),
  tool: z.enum(["pen", "pencil", "marker", "eraser"]),
  size: z.number().min(0.001).max(1),
  opacity: z.number().min(0).max(1),
  color: z.string().optional(),
  points: z.array(pointSchema).min(2),
});

const lineOpSchema = z.object({
  id: z.string().min(1),
  kind: z.literal("line"),
  tool: z.literal("line"),
  size: z.number().min(0.001).max(1),
  opacity: z.number().min(0).max(1),
  color: z.string().min(1),
  a: pointSchema,
  b: pointSchema,
});

const rectOpSchema = z.object({
  id: z.string().min(1),
  kind: z.literal("rect"),
  tool: z.literal("rect"),
  size: z.number().min(0.001).max(1),
  opacity: z.number().min(0).max(1),
  color: z.string().min(1),
  a: pointSchema,
  b: pointSchema,
});

const circleOpSchema = z.object({
  id: z.string().min(1),
  kind: z.literal("circle"),
  tool: z.literal("circle"),
  size: z.number().min(0.001).max(1),
  opacity: z.number().min(0).max(1),
  color: z.string().min(1),
  center: pointSchema,
  radius: z.number().min(0).max(1),
});

export const operationSchema = z.discriminatedUnion("kind", [
  strokeOpSchema,
  lineOpSchema,
  rectOpSchema,
  circleOpSchema,
]);

const noteDrawingSchema = z.object({
  ops: z.array(operationSchema),
});

const noteKeySchema = z
  .string()
  .refine((v) => {
    const match = /^(\d+):(\d+)$/.exec(v);
    if (!match) return false;
    return Number.isFinite(Number(match[1])) && Number.isFinite(Number(match[2]));
  })
  .transform((v) => v);

const frameSchema = z.object({
  id: z.string().min(1),
  durationFrames: z.number().int().min(1),
  notes: z.record(noteKeySchema, noteDrawingSchema),
});

const timelineSettingsSchema: z.ZodType<TimelineSettings> = z.object({
  fps: z.number().finite().min(1).max(240),
  loop: z.boolean(),
  onionSkin: z.object({
    enabled: z.boolean(),
    prevAlpha: z.number().min(0).max(1),
    nextAlpha: z.number().min(0).max(1),
  }),
});

export const stickyAnimationProjectSchema: z.ZodType<StickyAnimationProject> =
  z.object({
    schemaVersion: z.number().int().min(1),
    projectId: z.string().min(1),
    meta: z.object({
      name: z.string().min(1),
      createdAt: z.string().min(1),
      updatedAt: z.string().min(1),
    }),
    settings: z.object({
      grid: z.object({
        rows: z.number().int().min(1).max(80),
        cols: z.number().int().min(1).max(80),
        gapPx: z.number().min(0).max(80),
      }),
    }),
    timeline: timelineSettingsSchema,
    frames: z.array(frameSchema).min(1),
    assets: z.object({
      byId: z.record(z.string(), z.unknown()),
    }),
  });

export type StickyAnimationProjectSchema = z.infer<typeof stickyAnimationProjectSchema>;

export function validateProject(input: unknown) {
  return stickyAnimationProjectSchema.safeParse(input);
}

export function isValidNoteKey(row: number, col: number, key: string) {
  return key === noteKey(row, col);
}

