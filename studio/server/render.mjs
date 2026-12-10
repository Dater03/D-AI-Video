import fs from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { renderFrame } from "../shared/renderer.js";
import { durationOf } from "../shared/project.js";

export async function encodeVideo(
  project,
  { ffmpeg, output, resolveMedia, onProgress },
) {
  const duration = durationOf(project),
    frames = Math.ceil(duration * project.fps),
    images = new Map();
  for (const src of new Set(
    project.scenes.flatMap((s) =>
      s.layers.filter((l) => l.type === "image").map((l) => l.src),
    ),
  ))
    images.set(src, await loadImage(resolveMedia(src)));
  const canvas = createCanvas(project.width, project.height),
    ctx = canvas.getContext("2d");
  const args = [
    "-hide_banner",
    "-loglevel",
    "error",
    "-y",
    "-f",
    "rawvideo",
    "-pixel_format",
    "rgba",
    "-video_size",
    `${project.width}x${project.height}`,
    "-framerate",
    String(project.fps),
    "-i",
    "pipe:0",
  ];
  const tracks = Object.entries(project.audio).filter(([, v]) => v?.src);
  for (const [kind, track] of tracks) {
    if (kind === "music") args.push("-stream_loop", "-1");
    args.push("-i", resolveMedia(track.src));
  }
  if (tracks.length) {
    const filters = tracks.map(
      ([, track], i) =>
        `[${i + 1}:a]volume=${track.volume},apad,atrim=duration=${duration}[a${i}]`,
    );
    filters.push(
      tracks.map((_, i) => `[a${i}]`).join("") +
        `amix=inputs=${tracks.length}:normalize=0:duration=longest,alimiter=limit=0.95[aout]`,
    );
    args.push(
      "-filter_complex",
      filters.join(";"),
      "-map",
      "0:v:0",
      "-map",
      "[aout]",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
    );
  } else args.push("-an");
  args.push(
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-crf",
    "20",
    "-pix_fmt",
    "yuv420p",
    "-t",
    String(duration),
    "-movflags",
    "+faststart",
    output,
  );
  const process = spawn(ffmpeg, args, {
    windowsHide: true,
    stdio: ["pipe", "ignore", "pipe"],
  });
  let stderr = "",
    failure;
  process.stderr.on("data", (data) => {
    stderr = (stderr + data.toString()).slice(-5000);
  });
  process.stdin.on("error", (error) => {
    failure = error;
  });
  const completion = new Promise((resolve, reject) => {
    process.on("error", reject);
    process.on("close", (code) =>
      code === 0
        ? resolve()
        : reject(
            new Error(
              stderr || failure?.message || `FFmpeg thoát với mã ${code}`,
            ),
          ),
    );
  });
  // Attach immediately so a broken encoder cannot produce an unhandled rejection.
  completion.catch(() => {});
  try {
    for (let frame = 0; frame < frames; frame++) {
      if (failure || process.exitCode !== null)
        throw new Error(stderr || failure?.message || "Trình mã hóa đã dừng");
      renderFrame(ctx, project, frame / project.fps, { images });
      if (
        !process.stdin.write(
          Buffer.from(
            ctx.getImageData(0, 0, project.width, project.height).data,
          ),
        )
      ) {
        await Promise.race([
          once(process.stdin, "drain"),
          completion.then(() => {
            throw new Error("Trình mã hóa kết thúc sớm");
          }),
        ]);
      }
      if (frame % Math.max(1, Math.floor(project.fps / 2)) === 0) {
        onProgress(Math.min(98, Math.round((frame / frames) * 100)));
        await new Promise((resolve) => setImmediate(resolve));
      }
    }
    process.stdin.end();
    await completion;
    onProgress(100);
  } catch (error) {
    process.kill();
    await completion.catch(() => {});
    await fs.rm(output, { force: true });
    throw error;
  }
}
