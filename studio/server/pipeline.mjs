// Code Engine pipeline: drives `codex exec` with the directing-stickman-videos skill
// so a B1–B9 film can be planned, previewed, approved and rendered from the Studio UI.
import express from "express";
import fs from "node:fs/promises";
import { createWriteStream, existsSync, realpathSync, statSync } from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { pipelineRequestSchema, pipelineMessageSchema } from "./schema.mjs";
import { buildInitialPrompt, styleById } from "../shared/code-engine.js";

const SANDBOXES = ["read-only", "workspace-write", "danger-full-access"];
const SERVED_EXT = new Set([
  ".mp4",
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".srt",
  ".vtt",
  ".wav",
  ".mp3",
  ".m4a",
  ".json",
  ".md",
  ".txt",
]);
const LISTED_EXT = new Set([".mp4", ".srt", ".vtt"]);
const SKIP_DIRS = new Set([
  "node_modules",
  ".git",
  "__pycache__",
  ".cache",
  ".venv",
]);
const isId = (id) => /^[a-f0-9-]{36}$/.test(id);
const now = () => new Date().toISOString();
const clip = (text, max) => {
  const s = String(text ?? "");
  return s.length > max ? s.slice(0, max) + "…" : s;
};
const tail = (text, max) => {
  const s = String(text ?? "");
  return s.length > max ? "…" + s.slice(-max) : s;
};

/** Finds an executable on PATH; prefers real binaries over extensionless shims on Windows. */
export function locate(name) {
  const r = spawnSync(
    process.platform === "win32" ? "where.exe" : "which",
    [name],
    {
      encoding: "utf8",
      windowsHide: true,
    },
  );
  if (r.status !== 0) return null;
  const lines = r.stdout
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (process.platform !== "win32") return lines[0] || null;
  return (
    lines.find((l) => /\.exe$/i.test(l)) ||
    lines.find((l) => /\.(cmd|bat)$/i.test(l)) ||
    null
  );
}

/** How to spawn the Codex binary without a shell. Script paths are for tests and wrappers. */
function codexCommand(bin) {
  if (/\.(mjs|cjs|js)$/i.test(bin))
    return { file: process.execPath, prefix: [bin] };
  if (process.platform === "win32" && /\.(cmd|bat)$/i.test(bin))
    return {
      file: process.env.ComSpec || "cmd.exe",
      prefix: ["/d", "/c", bin],
    };
  return { file: bin, prefix: [] };
}

/** Turns one Codex JSONL event into a short log entry; unknown shapes are tolerated. */
export function describeEvent(e) {
  if (!e || typeof e !== "object") return null;
  const type = String(e.type || ""),
    item = e.item && typeof e.item === "object" ? e.item : {};
  if (type === "thread.started")
    return { kind: "info", text: "Bắt đầu phiên Codex" };
  if (type === "turn.started")
    return { kind: "info", text: "Codex bắt đầu lượt mới" };
  if (type === "turn.completed")
    return { kind: "info", text: "Codex kết thúc lượt" };
  if (type === "turn.failed")
    return {
      kind: "error",
      text: clip(e.error?.message || "Lượt Codex thất bại", 2000),
    };
  if (type === "error")
    return { kind: "error", text: clip(e.message || "Lỗi Codex", 2000) };
  if (type === "item.started" && item.type === "command_execution")
    return { kind: "running", text: "$ " + clip(item.command, 600) };
  if (type !== "item.completed") return null;
  switch (item.type) {
    case "agent_message":
      return { kind: "message", text: clip(item.text, 6000) };
    case "reasoning":
      return { kind: "reasoning", text: clip(item.text, 1500) };
    case "command_execution":
      return {
        kind: item.exit_code && item.exit_code !== 0 ? "error" : "command",
        text: `$ ${clip(item.command, 600)}${item.exit_code !== undefined && item.exit_code !== null ? `  → ${item.exit_code}` : ""}`,
        detail: tail(item.aggregated_output, 1500) || undefined,
      };
    case "file_change":
      return {
        kind: "file",
        text: clip(
          (Array.isArray(item.changes) ? item.changes : [])
            .map((c) => `${c.kind || "sửa"} ${c.path}`)
            .join("\n") || "Đổi file",
          1500,
        ),
      };
    case "web_search":
      return { kind: "info", text: "Tìm web: " + clip(item.query, 300) };
    case "mcp_tool_call":
      return {
        kind: "info",
        text: `Công cụ ${item.server || ""}/${item.tool || ""}`,
      };
    case "todo_list":
      return {
        kind: "todo",
        text: clip(
          (Array.isArray(item.items) ? item.items : [])
            .map((i) => `${i.completed ? "✔" : "○"} ${i.text}`)
            .join("\n"),
          2000,
        ),
      };
    case "error":
      // Item-level errors are non-fatal notices (e.g. feature warnings); turn failures come separately.
      return { kind: "warning", text: clip(item.message, 2000) };
    default:
      return item.type ? { kind: "info", text: String(item.type) } : null;
  }
}

function threadIdOf(e) {
  if (!e || typeof e !== "object") return null;
  for (const key of ["thread_id", "session_id", "conversation_id"])
    if (typeof e[key] === "string" && e[key]) return e[key];
  return null;
}

function resolveInside(base, rel) {
  if (typeof rel !== "string" || !rel || rel.length > 600 || rel.includes("\0"))
    return null;
  const full = path.isAbsolute(rel)
    ? path.resolve(rel)
    : path.resolve(base, rel);
  if (!full.startsWith(base + path.sep) || !existsSync(full)) return null;
  const real = realpathSync(full);
  if (!real.startsWith(realpathSync(base) + path.sep)) return null;
  return real;
}

async function walkMedia(base) {
  const found = [];
  let visited = 0;
  async function walk(dir, depth) {
    if (depth > 8 || visited > 5000) return;
    let entries;
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (++visited > 5000) return;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!SKIP_DIRS.has(entry.name)) await walk(full, depth + 1);
      } else if (
        entry.isFile() &&
        LISTED_EXT.has(path.extname(entry.name).toLowerCase())
      ) {
        const s = await fs.stat(full);
        found.push({
          path: path.relative(base, full).split(path.sep).join("/"),
          size: s.size,
          modifiedAt: s.mtime.toISOString(),
          kind: path.extname(entry.name).slice(1).toLowerCase(),
        });
      }
    }
  }
  await walk(base, 0);
  return found
    .sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt))
    .slice(0, 60);
}

export async function createPipeline({
  data,
  repo,
  ffmpeg,
  ffprobe,
  resolveUpload,
}) {
  const root = path.join(data, "pipelines");
  await fs.mkdir(root, { recursive: true });
  const skillDir = path.join(repo, "skills", "directing-stickman-videos"),
    skillFile = path.join(skillDir, "SKILL.md");
  const sandbox = SANDBOXES.includes(process.env.STUDIO_CODEX_SANDBOX)
    ? process.env.STUDIO_CODEX_SANDBOX
    : "danger-full-access";
  const codexBin = process.env.CODEX_BIN || locate("codex");
  const codex = { available: false, version: null, bin: codexBin };
  if (codexBin && existsSync(codexBin)) {
    const { file, prefix } = codexCommand(codexBin);
    const r = spawnSync(file, [...prefix, "--version"], {
      encoding: "utf8",
      windowsHide: true,
      timeout: 20000,
    });
    codex.available = r.status === 0;
    codex.version = r.status === 0 ? r.stdout.trim().split(/\r?\n/)[0] : null;
  }
  let active = null;
  const dirOf = (id) => path.join(root, id),
    projectOf = (id) => path.join(root, id, "project"),
    metaFile = (id) => path.join(root, id, "meta.json"),
    turnBase = (id, n) => path.join(root, id, "turns", String(n));

  async function saveMeta(meta) {
    meta.updatedAt = now();
    const file = metaFile(meta.id),
      temp = file + "." + randomUUID() + ".tmp";
    await fs.writeFile(temp, JSON.stringify(meta, null, 2));
    await fs.rename(temp, file);
  }
  async function loadMeta(id) {
    if (!isId(id)) return null;
    try {
      return JSON.parse(await fs.readFile(metaFile(id), "utf8"));
    } catch (e) {
      if (e.code === "ENOENT") return null;
      throw e;
    }
  }
  // A Studio restart orphans the turn; the Codex thread itself can still be resumed.
  for (const name of await fs.readdir(root)) {
    const meta = await loadMeta(name);
    if (meta?.status !== "running") continue;
    const turn = meta.turns.at(-1);
    if (turn && turn.status === "running") {
      turn.status = "failed";
      turn.endedAt = now();
      turn.error =
        "Studio đã khởi động lại khi Codex đang chạy. Gửi tin nhắn để tiếp tục phiên.";
    }
    meta.status = "failed";
    await saveMeta(meta);
  }

  async function readStatus(id) {
    const base = projectOf(id),
      file = path.join(base, "studio-status.json");
    try {
      if (statSync(file).size > 65536) return null;
      const raw = JSON.parse(
        (await fs.readFile(file, "utf8")).replace(/^﻿/, ""),
      );
      const media = (value) => {
        const real =
          typeof value === "string" ? resolveInside(base, value) : null;
        return real
          ? path.relative(base, real).split(path.sep).join("/")
          : null;
      };
      return {
        stage: typeof raw.stage === "string" ? clip(raw.stage, 40) : null,
        summary:
          typeof raw.summary === "string" ? clip(raw.summary, 600) : null,
        question:
          typeof raw.question === "string" ? clip(raw.question, 1200) : null,
        preview: media(raw.preview),
        final: media(raw.final),
      };
    } catch {
      return null;
    }
  }
  async function readLog(id, n) {
    const file = turnBase(id, n) + ".events.jsonl";
    let text = "";
    try {
      const handle = await fs.open(file, "r");
      try {
        const { size } = await handle.stat(),
          length = Math.min(size, 2 * 1024 * 1024),
          buffer = Buffer.alloc(length);
        await handle.read(buffer, 0, length, size - length);
        text = buffer.toString("utf8");
      } finally {
        await handle.close();
      }
    } catch {
      return [];
    }
    const entries = [];
    for (const line of text.split(/\r?\n/)) {
      if (!line.trim()) continue;
      try {
        const entry = describeEvent(JSON.parse(line));
        if (entry) entries.push(entry);
      } catch {
        /* A partial first line from the 2 MB window is skipped. */
      }
    }
    return entries.slice(-300);
  }

  function childEnv(id) {
    const env = {
      ...process.env,
      STUDIO_PIPELINE_ID: id,
      STUDIO_PROJECT_DIR: projectOf(id),
    };
    if (ffmpeg && !env.FFMPEG) env.FFMPEG = ffmpeg;
    if (ffprobe && !env.FFPROBE) env.FFPROBE = ffprobe;
    const pathKey =
      Object.keys(env).find((k) => k.toUpperCase() === "PATH") || "PATH";
    const extra = [ffmpeg, ffprobe].filter(Boolean).map((f) => path.dirname(f));
    env[pathKey] = [...new Set(extra), env[pathKey] || ""].join(path.delimiter);
    return env;
  }

  function killTree(child) {
    if (!child?.pid) return;
    if (process.platform === "win32")
      spawn("taskkill", ["/PID", String(child.pid), "/T", "/F"], {
        windowsHide: true,
        stdio: "ignore",
      }).on("error", () => child.kill());
    else child.kill("SIGTERM");
  }

  async function startTurn(meta, input, prompt) {
    const n = meta.turns.length + 1,
      base = turnBase(meta.id, n),
      cwd = projectOf(meta.id);
    await fs.mkdir(path.dirname(base), { recursive: true });
    await fs.writeFile(base + ".prompt.md", prompt);
    const common = [
      "--json",
      "--skip-git-repo-check",
      "-c",
      'approval_policy="never"',
      "-o",
      base + ".last.md",
    ];
    const args = meta.threadId
      ? [
          "exec",
          "resume",
          ...common,
          "-c",
          `sandbox_mode="${sandbox}"`,
          meta.threadId,
          "-",
        ]
      : ["exec", ...common, "--sandbox", sandbox, "-C", cwd, "-"];
    const turn = { n, input, startedAt: now(), status: "running" };
    meta.turns.push(turn);
    meta.status = "running";
    meta.error = null;
    await saveMeta(meta);
    const { file, prefix } = codexCommand(codex.bin);
    const child = spawn(file, [...prefix, ...args], {
      cwd,
      env: childEnv(meta.id),
      windowsHide: true,
      stdio: ["pipe", "pipe", "pipe"],
    });
    const run = { id: meta.id, n, child, cancelled: false };
    active = run;
    const events = createWriteStream(base + ".events.jsonl"),
      errors = createWriteStream(base + ".stderr.log");
    let pending = "",
      stderr = "",
      threadId = null,
      eventError = null,
      finished = false;
    child.stdout.on("data", (chunk) => {
      events.write(chunk);
      pending += chunk.toString("utf8");
      const lines = pending.split(/\r?\n/);
      pending = lines.pop();
      for (const line of lines) {
        try {
          const event = JSON.parse(line);
          if (event.type === "thread.started" || !threadId)
            threadId = threadIdOf(event) || threadId;
          // Codex reports account/turn failures (e.g. out of credits) as events, not stderr.
          if (event.type === "turn.failed" && event.error?.message)
            eventError = event.error.message;
          else if (event.type === "error" && event.message)
            eventError = event.message;
        } catch {
          /* Non-JSON output is kept in the raw log only. */
        }
      }
    });
    child.stderr.on("data", (chunk) => {
      errors.write(chunk);
      stderr = (stderr + chunk.toString("utf8")).slice(-4000);
    });
    child.stdin.on("error", () => {});
    child.stdin.end(prompt);
    const finish = async (code, spawnError) => {
      if (finished) return;
      finished = true;
      events.end();
      errors.end();
      try {
        await settle(code, spawnError);
      } finally {
        // Release only after the final state is on disk, so pollers never see "idle but running".
        if (active === run) active = null;
      }
    };
    const settle = async (code, spawnError) => {
      const fresh = (await loadMeta(meta.id)) || meta,
        t = fresh.turns.find((x) => x.n === n) || turn;
      if (threadId && /^[A-Za-z0-9_.:-]{1,200}$/.test(threadId))
        fresh.threadId = threadId;
      t.endedAt = now();
      t.exitCode = code;
      try {
        t.message = clip(await fs.readFile(base + ".last.md", "utf8"), 20000);
      } catch {
        t.message = null;
      }
      if (run.cancelled) {
        t.status = fresh.status = "cancelled";
      } else if (code === 0 && !spawnError) {
        t.status = "complete";
        fresh.status = "waiting";
        if (!fresh.threadId)
          fresh.error =
            "Không đọc được mã phiên Codex; lượt sau sẽ mở phiên mới.";
      } else {
        t.status = fresh.status = "failed";
        t.error = clip(
          spawnError?.message ||
            eventError ||
            tail(stderr, 1500) ||
            `Codex thoát với mã ${code}`,
          2000,
        );
      }
      await saveMeta(fresh);
    };
    child.on("error", (error) => finish(null, error).catch(console.error));
    child.on("close", (code) => finish(code).catch(console.error));
  }

  async function view(meta, { log = true } = {}) {
    const last = meta.turns.at(-1);
    return {
      ...meta,
      projectDir: projectOf(meta.id),
      running: active?.id === meta.id,
      status_file: await readStatus(meta.id),
      media: await walkMedia(projectOf(meta.id)),
      log: log && last ? await readLog(meta.id, last.n) : [],
    };
  }

  const router = express.Router();
  router.get("/status", (req, res) =>
    res.json({
      codex: { available: codex.available, version: codex.version },
      ffmpeg: Boolean(ffmpeg),
      ffprobe: Boolean(ffprobe),
      skill: existsSync(skillFile),
      skillDependencies: existsSync(path.join(skillDir, "node_modules")),
      sandbox,
      busy: active?.id || null,
    }),
  );
  router.get("/", async (req, res) => {
    const list = [];
    for (const name of await fs.readdir(root)) {
      const meta = await loadMeta(name);
      if (!meta) continue;
      list.push({
        id: meta.id,
        style: meta.style,
        ratio: meta.ratio,
        title: meta.title,
        status: meta.status,
        stage: (await readStatus(meta.id))?.stage || null,
        running: active?.id === meta.id,
        updatedAt: meta.updatedAt,
      });
    }
    res.json(list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
  });
  router.post("/", async (req, res) => {
    const request = pipelineRequestSchema.parse(req.body);
    if (!codex.available)
      return res
        .status(503)
        .json({
          error: "Không tìm thấy Codex CLI. Cài Codex hoặc đặt biến CODEX_BIN.",
        });
    if (active)
      return res
        .status(409)
        .json({
          error:
            "Codex đang chạy một video khác. Chờ lượt đó xong hoặc hủy nó.",
        });
    const id = randomUUID(),
      cwd = projectOf(id);
    await fs.mkdir(path.join(cwd, "inputs"), { recursive: true });
    let voiceFile = null;
    if (request.voice) {
      const source = resolveUpload(request.voice);
      if (!existsSync(source)) {
        await fs.rm(dirOf(id), { recursive: true, force: true });
        return res
          .status(400)
          .json({ error: "Không tìm thấy file giọng đọc đã tải lên" });
      }
      voiceFile = path.join(
        cwd,
        "inputs",
        "narration" + path.extname(source).toLowerCase(),
      );
      await fs.copyFile(source, voiceFile);
    }
    const style = styleById(request.style);
    const meta = {
      id,
      style: request.style,
      ratio: request.ratio,
      duration: request.duration,
      language: request.language,
      topic: request.topic,
      notes: request.notes || null,
      voiceFile: voiceFile
        ? path.relative(cwd, voiceFile).split(path.sep).join("/")
        : null,
      title: clip(request.topic.split(/\r?\n/)[0], 90),
      sandbox,
      status: "running",
      threadId: null,
      error: null,
      createdAt: now(),
      updatedAt: now(),
      turns: [],
    };
    const prompt = buildInitialPrompt(
      { ...request, voiceFile },
      {
        skillFile,
        skillDir,
        projectDir: cwd,
        ffmpeg,
        ffprobe,
        statusFile: path.join(cwd, "studio-status.json"),
      },
    );
    const input = `${style.id} · ${style.english} · ${request.ratio} · ~${request.duration}s · ${request.language}${voiceFile ? " · có giọng đọc tải lên" : ""}\n${request.topic}`;
    await startTurn(meta, input, prompt);
    res.status(201).json(await view(meta, { log: false }));
  });
  router.get("/:id", async (req, res) => {
    const meta = await loadMeta(req.params.id);
    if (!meta)
      return res.status(404).json({ error: "Không tìm thấy phiên dựng video" });
    res.json(await view(meta));
  });
  router.post("/:id/messages", async (req, res) => {
    const { text } = pipelineMessageSchema.parse(req.body);
    const meta = await loadMeta(req.params.id);
    if (!meta)
      return res.status(404).json({ error: "Không tìm thấy phiên dựng video" });
    if (!codex.available)
      return res.status(503).json({ error: "Không tìm thấy Codex CLI" });
    if (active)
      return res
        .status(409)
        .json({
          error:
            active.id === meta.id
              ? "Codex đang chạy lượt này. Chờ xong rồi trả lời."
              : "Codex đang chạy một video khác.",
        });
    if (meta.threadId) await startTurn(meta, text, text);
    else {
      // No session to resume (first turn failed early): start over with the original brief.
      const first = await fs.readFile(
        turnBase(meta.id, 1) + ".prompt.md",
        "utf8",
      );
      await startTurn(
        meta,
        text,
        first + "\n\n## Lời nhắn mới của người dùng\n" + text,
      );
    }
    res.status(202).json(await view(meta, { log: false }));
  });
  router.post("/:id/cancel", async (req, res) => {
    if (!isId(req.params.id) || active?.id !== req.params.id)
      return res
        .status(409)
        .json({ error: "Không có lượt Codex nào đang chạy cho phiên này" });
    active.cancelled = true;
    killTree(active.child);
    res.status(202).json({ ok: true });
  });
  router.get("/:id/file", async (req, res) => {
    if (!isId(req.params.id)) return res.status(404).end();
    const real = resolveInside(
      projectOf(req.params.id),
      String(req.query.path || ""),
    );
    if (
      !real ||
      !SERVED_EXT.has(path.extname(real).toLowerCase()) ||
      !statSync(real).isFile()
    )
      return res.status(404).json({ error: "Không tìm thấy file" });
    res.sendFile(real, {
      dotfiles: "allow",
      headers: { "Content-Disposition": "inline" },
    });
  });
  return { router, codex, sandbox };
}
