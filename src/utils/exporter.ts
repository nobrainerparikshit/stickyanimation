"use client";

import JSZip from "jszip";
import { FFmpeg } from "@ffmpeg/ffmpeg";
import type { StickyAnimationProject } from "@/domain/project/projectTypes";
import { renderAllFrames } from "@/domain/project/render";
import type { ExportFormat } from "@/state/studioStore";

type ExportOptions = {
  format: ExportFormat;
  scale: number;
  background: string;
  onProgress?: (progress: number) => void;
  signal?: AbortSignal;
};

async function makeFfmpeg() {
  const ffmpeg = new FFmpeg();
  await ffmpeg.load();
  return ffmpeg;
}

async function makePngSequenceZip(
  project: StickyAnimationProject,
  sizePx: number,
  background: string,
  onProgress?: (p: number) => void
) {
  const zip = new JSZip();
  const frames = await renderAllFrames(project, sizePx, background);
  const pad = String(frames.length).length;
  frames.forEach((f, i) => {
    const name = `frame-${String(i + 1).padStart(pad, "0")}_d${f.durationFrames}.png`;
    zip.file(name, f.pngData);
    if (onProgress) onProgress((i + 1) / frames.length * 0.85);
  });
  const manifest = {
    fps: project.timeline.fps,
    loop: project.timeline.loop,
    frames: frames.map((f, i) => ({
      file: `frame-${String(i + 1).padStart(pad, "0")}_d${f.durationFrames}.png`,
      durationFrames: f.durationFrames,
    })),
  };
  zip.file("manifest.json", JSON.stringify(manifest, null, 2));
  const blob = await zip.generateAsync({ type: "blob" }, (meta) => {
    if (onProgress) onProgress(0.85 + (meta.percent / 100) * 0.15);
  });
  return blob;
}

async function writeFramesToFfmpeg(
  ffmpeg: FFmpeg,
  frames: Awaited<ReturnType<typeof renderAllFrames>>,
  fps: number,
  onProgress?: (p: number) => void
) {
  // Expand frames by duration.
  let written = 0;
  const total = frames.reduce((acc, f) => acc + f.durationFrames, 0);
  let seq = 1;
  for (let i = 0; i < frames.length; i++) {
    const f = frames[i]!;
    for (let j = 0; j < f.durationFrames; j++) {
      const name = `frame_${String(seq).padStart(4, "0")}.png`;
      await ffmpeg.writeFile(name, f.pngData);
      seq += 1;
      written += 1;
      if (onProgress) onProgress(written / total * 0.5);
    }
  }
  return total;
}

async function exportWithFfmpeg(
  project: StickyAnimationProject,
  format: ExportFormat,
  sizePx: number,
  background: string,
  onProgress?: (p: number) => void
) {
  const ffmpeg = await makeFfmpeg();
  const frames = await renderAllFrames(project, sizePx, background);

  const totalFrames = await writeFramesToFfmpeg(ffmpeg, frames, project.timeline.fps, onProgress);

  ffmpeg.on("progress", ({ progress }) => {
    if (onProgress) onProgress(0.5 + (progress / 100) * 0.5);
  });

  const fps = Math.max(1, Math.min(240, project.timeline.fps));
  const inputPattern = "frame_%04d.png";
  let output = "";
  let args: string[] = [];

  if (format === "gif") {
    output = "out.gif";
    args = ["-framerate", String(fps), "-i", inputPattern, "-vf", "split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse", "-loop", project.timeline.loop ? "0" : "1", output];
  } else if (format === "mp4") {
    output = "out.mp4";
    args = ["-framerate", String(fps), "-i", inputPattern, "-c:v", "libx264", "-pix_fmt", "yuv420p", output];
  } else if (format === "webm") {
    output = "out.webm";
    args = ["-framerate", String(fps), "-i", inputPattern, "-c:v", "libvpx-vp9", "-b:v", "1M", "-pix_fmt", "yuva420p", "-auto-alt-ref", "0", output];
  } else {
    throw new Error("Unsupported format for ffmpeg");
  }

  await ffmpeg.exec(args);

  const data = await ffmpeg.readFile(output);
  const blob =
    format === "gif"
      ? new Blob([data], { type: "image/gif" })
      : format === "mp4"
        ? new Blob([data], { type: "video/mp4" })
        : new Blob([data], { type: "video/webm" });

  // Cleanup to free memory.
  const seq = totalFrames;
  for (let i = 1; i <= seq; i++) {
    const name = `frame_${String(i).padStart(4, "0")}.png`;
    try {
      await ffmpeg.deleteFile(name);
    } catch {
      // ignore
    }
  }
  try {
    await ffmpeg.deleteFile(output);
  } catch {
    // ignore
  }

  return blob;
}

export async function exportProjectMedia(
  project: StickyAnimationProject,
  options: ExportOptions
) {
  const sizePx = Math.round(1024 * options.scale);
  const background = options.background;

  if (options.format === "pngSequence") {
    return await makePngSequenceZip(project, sizePx, background, options.onProgress);
  }

  return await exportWithFfmpeg(project, options.format, sizePx, background, options.onProgress);
}

