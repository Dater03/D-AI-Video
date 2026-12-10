import express from "express";
import multer from "multer";
import fs from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID, timingSafeEqual } from "node:crypto";
import { spawnSync } from "node:child_process";
import { createServer as createHttpServer } from "node:http";
import { GlobalFonts } from "@napi-rs/canvas";
import ffmpegStatic from "ffmpeg-static";
import { projectSchema, mediaSource } from "./schema.mjs";
import { encodeVideo } from "./render.mjs";
import { createPipeline, locate } from "./pipeline.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const repo = path.resolve(root, ".."),
  skillAssets = path.join(repo, "skills/directing-stickman-videos/assets");
const data = path.resolve(
  process.env.STUDIO_DATA_DIR || path.join(root, "data"),
);
for (const name of ["projects", "uploads", "exports", "jobs"])
  await fs.mkdir(path.join(data, name), { recursive: true });
const font = path.join(skillAssets, "fonts/NotoSans.ttf");
if (!GlobalFonts.registerFromPath(font, "Studio"))
  throw new Error("Không tải được font NotoSans của D-Video");
const ffmpeg = process.env.FFMPEG || ffmpegStatic;
const ffprobe = process.env.FFPROBE || locate("ffprobe");
const encoderReady = () =>
  Boolean(ffmpeg) &&
  spawnSync(ffmpeg, ["-version"], { windowsHide: true, stdio: "ignore" })
    .status === 0;
const token = randomUUID(),
  jobs = new Map();
let busy = false;
const isId = (id) => /^[a-f0-9-]{36}$/.test(id);
const projectFile = (id) => path.join(data, "projects", `${id}.json`);
const app = express();
const httpServer = createHttpServer(app);
app.disable("x-powered-by");
app.use((req, res, next) => {
  if (!/^((127\.0\.0\.1|localhost)(:\d+)?)$/.test(req.headers.host || ""))
    return res.status(403).json({ error: "Studio chỉ phục vụ trên localhost" });
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.path.startsWith("/api/")) res.setHeader("Cache-Control", "no-store");
  if (["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) {
    const origin = req.headers.origin;
    if (origin && !["http://" + req.headers.host].includes(origin))
      return res
        .status(403)
        .json({ error: "Không chấp nhận yêu cầu từ trang khác" });
    const provided = Buffer.from(String(req.headers["x-studio-token"] || "")),
      expected = Buffer.from(token);
    if (
      provided.length !== expected.length ||
      !timingSafeEqual(provided, expected)
    )
      return res
        .status(403)
        .json({ error: "Phiên làm việc không hợp lệ. Hãy tải lại Studio." });
  }
  next();
});
app.use(express.json({ limit: "3mb" }));
app.get("/api/health", (req, res) =>
  res.json({
    ok: true,
    token,
    renderer: true,
    ffmpeg: encoderReady(),
    codex: pipeline.codex.available,
    version: "0.1.0",
  }),
);
app.get("/api/projects", async (req, res) => {
  const files = await fs.readdir(path.join(data, "projects"));
  const projects = await Promise.all(
    files
      .filter((f) => /^[a-f0-9-]{36}\.json$/.test(f))
      .map((f) =>
        fs.readFile(path.join(data, "projects", f), "utf8").then(JSON.parse),
      ),
  );
  res.json(projects.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
});
async function saveProject(req, res, update) {
  const p = projectSchema.parse(req.body),
    id = update ? req.params.id : randomUUID();
  if (!isId(id))
    return res.status(400).json({ error: "ID dự án không hợp lệ" });
  let old;
  if (update) {
    try {
      old = JSON.parse(await fs.readFile(projectFile(id), "utf8"));
    } catch (e) {
      if (e.code === "ENOENT")
        return res.status(404).json({ error: "Không tìm thấy dự án" });
      throw e;
    }
  }
  const now = new Date().toISOString(),
    saved = { ...p, id, createdAt: old?.createdAt || now, updatedAt: now };
  const file = projectFile(id),
    temp = file + "." + randomUUID() + ".tmp";
  await fs.writeFile(temp, JSON.stringify(saved, null, 2));
  await fs.rename(temp, file);
  res.status(update ? 200 : 201).json(saved);
}
app.post("/api/projects", (req, res) => saveProject(req, res, false));
app.put("/api/projects/:id", (req, res) => saveProject(req, res, true));
const extensions = new Map([
  [".png", "image"],
  [".jpg", "image"],
  [".jpeg", "image"],
  [".webp", "image"],
  [".mp3", "audio"],
  [".wav", "audio"],
  [".m4a", "audio"],
  [".ogg", "audio"],
]);
const upload = multer({
  storage: multer.diskStorage({
    destination: path.join(data, "uploads"),
    filename: (req, file, callback) =>
      callback(
        null,
        randomUUID() + path.extname(file.originalname).toLowerCase(),
      ),
  }),
  limits: { fileSize: 50 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, callback) =>
    extensions.has(path.extname(file.originalname).toLowerCase())
      ? callback(null, true)
      : callback(
          new Error("Chỉ hỗ trợ PNG, JPG, WebP, MP3, WAV, M4A hoặc OGG"),
        ),
});
app.post("/api/uploads", upload.single("file"), (req, res) => {
  if (!req.file) return res.status(400).json({ error: "Chưa chọn file" });
  res.status(201).json({
    name: req.file.originalname,
    src: "/media/" + req.file.filename,
    kind: extensions.get(path.extname(req.file.filename)),
  });
});
function resolveMedia(src) {
  mediaSource.parse(src);
  return src.startsWith("/media/")
    ? path.join(data, "uploads", path.basename(src))
    : path.join(skillAssets, "b1", path.basename(src));
}
app.get("/media/:name", (req, res) => {
  const src = "/media/" + req.params.name;
  if (!mediaSource.safeParse(src).success) return res.status(404).end();
  res.sendFile(resolveMedia(src));
});
app.get("/bundled/:name", (req, res) => {
  const src = "/bundled/" + req.params.name;
  if (!mediaSource.safeParse(src).success) return res.status(404).end();
  res.sendFile(resolveMedia(src));
});
app.get("/fonts/studio.ttf", (req, res) => res.sendFile(font));
async function persistJob(job) {
  await fs.writeFile(
    path.join(data, "jobs", job.id + ".json"),
    JSON.stringify(job),
  );
}
app.post("/api/renders", async (req, res) => {
  const project = projectSchema.parse(req.body.project);
  for (const src of [
    ...project.scenes.flatMap((s) =>
      s.layers.filter((l) => l.type === "image").map((l) => l.src),
    ),
    ...Object.values(project.audio).map((a) => a.src),
  ]) {
    if (!existsSync(resolveMedia(src)))
      return res.status(400).json({ error: "Thiếu media: " + src });
  }
  if (busy)
    return res
      .status(409)
      .json({ error: "Một video đang được xuất. Vui lòng chờ hoàn tất." });
  if (!encoderReady())
    return res.status(503).json({
      error:
        "FFmpeg chưa sẵn sàng. Chạy npm install trong studio hoặc cấu hình FFMPEG.",
    });
  const job = {
    id: randomUUID(),
    status: "queued",
    progress: 0,
    createdAt: new Date().toISOString(),
  };
  jobs.set(job.id, job);
  busy = true;
  try {
    await persistJob(job);
  } catch (error) {
    busy = false;
    jobs.delete(job.id);
    throw error;
  }
  res.status(202).json(job);
  const output = path.join(data, "exports", job.id + ".part.mp4");
  setImmediate(async () => {
    try {
      job.status = "rendering";
      await encodeVideo(project, {
        ffmpeg,
        output,
        resolveMedia,
        onProgress: (progress) => {
          job.progress = progress;
        },
      });
      await fs.rename(output, path.join(data, "exports", job.id + ".mp4"));
      job.status = "complete";
      job.progress = 100;
      job.url = "/exports/" + job.id + ".mp4";
    } catch (e) {
      job.status = "failed";
      job.error = e.message;
    } finally {
      busy = false;
      await persistJob(job).catch(console.error);
    }
  });
});
async function getJob(id) {
  if (!isId(id)) return null;
  if (jobs.has(id)) return jobs.get(id);
  try {
    const job = JSON.parse(
      await fs.readFile(path.join(data, "jobs", id + ".json"), "utf8"),
    );
    if (["queued", "rendering"].includes(job.status)) {
      job.status = "failed";
      job.error = "Studio đã khởi động lại. Hãy xuất lại video.";
    }
    return job;
  } catch (e) {
    if (e.code === "ENOENT") return null;
    throw e;
  }
}
app.get("/api/renders/:id", async (req, res) => {
  const job = await getJob(req.params.id);
  job
    ? res.json(job)
    : res.status(404).json({ error: "Không tìm thấy lượt xuất video" });
});
app.get("/exports/:name", async (req, res) => {
  const match = req.params.name.match(/^([a-f0-9-]{36})\.mp4$/);
  const job = match && (await getJob(match[1]));
  if (job?.status !== "complete") return res.status(404).end();
  res.sendFile(path.join(data, "exports", req.params.name));
});
// Code Engine B1–B9: Studio drives Codex CLI with the directing-stickman-videos skill.
const pipeline = await createPipeline({
  data,
  repo,
  ffmpeg,
  ffprobe,
  resolveUpload: resolveMedia,
});
app.use("/api/pipelines", pipeline.router);
app.use("/api", (req, res) =>
  res.status(404).json({ error: "Không tìm thấy API" }),
);
if (
  process.argv.includes("--dev") ||
  !existsSync(path.join(root, "dist/index.html"))
) {
  const { createServer } = await import("vite");
  const vite = await createServer({
    root,
    server: { middlewareMode: true, hmr: { server: httpServer } },
    appType: "custom",
  });
  app.use(vite.middlewares);
  app.get("/{*path}", async (req, res, next) => {
    try {
      res
        .type("html")
        .send(
          await vite.transformIndexHtml(
            req.originalUrl,
            await fs.readFile(path.join(root, "index.html"), "utf8"),
          ),
        );
    } catch (e) {
      vite.ssrFixStacktrace(e);
      next(e);
    }
  });
} else {
  app.use(express.static(path.join(root, "dist")));
  app.get("/{*path}", (req, res) =>
    res.sendFile(path.join(root, "dist/index.html")),
  );
}
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  const status =
    error.name === "ZodError"
      ? 400
      : error.code === "LIMIT_FILE_SIZE" || error.type === "entity.too.large"
        ? 413
        : error.status === 404
          ? 404
          : 400;
  res.status(status).json({
    error:
      error.issues?.[0]?.message || error.message || "Không thể xử lý yêu cầu",
  });
});
const port = Number(process.env.PORT || 4317);
httpServer.listen(port, "127.0.0.1", () =>
  console.log(
    `\n  D-VIDEO STUDIO\n  http://127.0.0.1:${port}\n  Local projects: ${data}\n`,
  ),
);
