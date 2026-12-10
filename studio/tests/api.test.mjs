import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import net from "node:net";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { createCanvas } from "@napi-rs/canvas";
import ffmpeg from "ffmpeg-static";
import { makeProject } from "../shared/project.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let process,
  base,
  token,
  temp,
  logs = "";
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function request(url, { method = "GET", body, headers = {} } = {}) {
  const response = await fetch(base + url, {
    method,
    headers: {
      "X-Studio-Token": token,
      ...(body instanceof FormData
        ? {}
        : { "Content-Type": "application/json" }),
      ...headers,
    },
    ...(body === undefined
      ? {}
      : { body: body instanceof FormData ? body : JSON.stringify(body) }),
  });
  return { status: response.status, body: await response.json() };
}
before(async () => {
  temp = await mkdtemp(path.join(os.tmpdir(), "d-video-studio-test-"));
  const port = await new Promise((resolve) => {
    const server = net.createServer();
    server.listen(0, "127.0.0.1", () => {
      const port = server.address().port;
      server.close(() => resolve(port));
    });
  });
  base = `http://127.0.0.1:${port}`;
  process = spawn(globalThis.process.execPath, ["server/index.mjs"], {
    cwd: root,
    env: {
      ...globalThis.process.env,
      PORT: String(port),
      STUDIO_DATA_DIR: temp,
    },
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  process.stdout.on("data", (d) => (logs += d));
  process.stderr.on("data", (d) => (logs += d));
  for (let i = 0; i < 100; i++) {
    try {
      const health = await fetch(base + "/api/health").then((r) => r.json());
      token = health.token;
      assert.equal(health.ffmpeg, true);
      return;
    } catch {
      if (process.exitCode !== null) throw new Error(logs);
      await sleep(100);
    }
  }
  throw new Error("Server did not start: " + logs);
});
after(async () => {
  if (process) {
    const closed = new Promise((resolve) => process.once("close", resolve));
    process.kill();
    await closed;
  }
  if (temp) await rm(temp, { recursive: true, force: true });
});

test("project persistence and write access follow the local API contract", async () => {
  const p = makeProject("blank");
  assert.deepEqual((await request("/api/projects")).body, []);
  assert.equal(
    (
      await request("/api/projects", {
        method: "POST",
        body: p,
        headers: { "X-Studio-Token": "" },
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await request("/api/projects", {
        method: "POST",
        body: p,
        headers: { Origin: "https://other.example" },
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await request("/api/projects", {
        method: "POST",
        body: { ...p, width: 999 },
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await request("/api/projects/00000000-0000-0000-0000-000000000000", {
        method: "PUT",
        body: p,
      })
    ).status,
    404,
  );
  const created = await request("/api/projects", { method: "POST", body: p });
  assert.equal(created.status, 201);
  assert.notEqual(created.body.id, p.id);
  const updated = await request("/api/projects/" + created.body.id, {
    method: "PUT",
    body: { ...created.body, name: "Tên tiếng Việt được giữ nguyên" },
  });
  assert.equal(updated.status, 200);
  const list = await request("/api/projects");
  assert.equal(list.body.length, 1);
  assert.equal(list.body[0].name, "Tên tiếng Việt được giữ nguyên");
  const persisted = JSON.parse(
    await readFile(
      path.join(temp, "projects", created.body.id + ".json"),
      "utf8",
    ),
  );
  assert.equal(persisted.name, list.body[0].name);
  assert.equal((await readdir(path.join(temp, "projects"))).length, 1);
});

test("uploaded media produces a playable H.264 MP4 with AAC audio and changing frames", async () => {
  const invalid = new FormData();
  invalid.append("file", new Blob(["echo bad"]), "run.cmd");
  assert.equal(
    (await request("/api/uploads", { method: "POST", body: invalid })).status,
    400,
  );
  const canvas = createCanvas(80, 80),
    ctx = canvas.getContext("2d");
  ctx.fillStyle = "#dc7755";
  ctx.fillRect(0, 0, 80, 80);
  const imageData = new FormData();
  imageData.append("file", new Blob([canvas.toBuffer("image/png")]), "art.png");
  const image = await request("/api/uploads", {
    method: "POST",
    body: imageData,
  });
  assert.equal(image.status, 201);
  const wav = spawnSync(
    ffmpeg,
    [
      "-hide_banner",
      "-loglevel",
      "error",
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=440:sample_rate=44100:duration=1.2",
      "-f",
      "wav",
      "pipe:1",
    ],
    { encoding: null, maxBuffer: 4 * 1024 * 1024, windowsHide: true },
  );
  assert.equal(wav.status, 0);
  const audioData = new FormData();
  audioData.append("file", new Blob([wav.stdout]), "test-tone.wav");
  const audio = await request("/api/uploads", {
    method: "POST",
    body: audioData,
  });
  assert.equal(audio.status, 201);
  const p = makeProject("blank");
  p.scenes[0].duration = 1.2;
  p.fps = 24;
  p.audio.voice = { ...audio.body, volume: 0.6 };
  delete p.audio.voice.kind;
  p.scenes[0].layers.push({
    id: globalThis.crypto.randomUUID(),
    type: "image",
    x: 500,
    y: 400,
    w: 80,
    h: 80,
    color: "#ffffff",
    animation: "pop",
    src: image.body.src,
  });
  const started = await request("/api/renders", {
    method: "POST",
    body: { project: p },
  });
  assert.equal(started.status, 202);
  assert.equal(
    (await request("/api/renders", { method: "POST", body: { project: p } }))
      .status,
    409,
  );
  let job = started.body;
  for (
    let i = 0;
    i < 180 && !["complete", "failed"].includes(job.status);
    i++
  ) {
    await sleep(200);
    job = (await request("/api/renders/" + job.id)).body;
  }
  assert.equal(job.status, "complete", job.error);
  assert.equal(job.progress, 100);
  const downloaded = await fetch(base + job.url);
  assert.equal(downloaded.status, 200);
  assert.equal(downloaded.headers.get("content-type"), "video/mp4");
  assert.ok((await downloaded.arrayBuffer()).byteLength > 10000);
  const video = path.join(temp, "exports", job.id + ".mp4");
  const info = spawnSync(
    ffmpeg,
    ["-hide_banner", "-i", video, "-f", "null", "-"],
    { encoding: "utf8", windowsHide: true },
  );
  assert.equal(info.status, 0, info.stderr);
  assert.match(info.stderr, /Video: h264/);
  assert.match(info.stderr, /1280x720/);
  assert.match(info.stderr, /Audio: aac/);
  const frame = (t) =>
    spawnSync(
      ffmpeg,
      [
        "-hide_banner",
        "-loglevel",
        "error",
        "-ss",
        t,
        "-i",
        video,
        "-frames:v",
        "1",
        "-f",
        "image2pipe",
        "-vcodec",
        "png",
        "pipe:1",
      ],
      { encoding: null, maxBuffer: 8 * 1024 * 1024, windowsHide: true },
    ).stdout;
  assert.notEqual(
    createHash("sha256").update(frame("0")).digest("hex"),
    createHash("sha256").update(frame("0.8")).digest("hex"),
  );
  const decoded = spawnSync(
    ffmpeg,
    [
      "-hide_banner",
      "-loglevel",
      "error",
      "-i",
      video,
      "-vn",
      "-ar",
      "8000",
      "-f",
      "s16le",
      "pipe:1",
    ],
    { encoding: null, maxBuffer: 1024 * 1024, windowsHide: true },
  );
  assert.equal(decoded.status, 0);
  let peak = 0;
  for (let i = 0; i < decoded.stdout.length - 1; i += 2)
    peak = Math.max(peak, Math.abs(decoded.stdout.readInt16LE(i)));
  assert.ok(peak > 500, "Audio stream must contain actual sound");
  const missing = structuredClone(p);
  missing.audio.voice.src = "/media/00000000-0000-0000-0000-000000000000.wav";
  assert.equal(
    (
      await request("/api/renders", {
        method: "POST",
        body: { project: missing },
      })
    ).status,
    400,
  );
  assert.equal(
    (await request("/api/renders/00000000-0000-0000-0000-000000000000")).status,
    404,
  );
  const portrait = makeProject("blank", "9:16");
  portrait.scenes[0].duration = 2.4;
  portrait.fps = 24;
  portrait.audio.music = {
    src: audio.body.src,
    name: "Looping test tone",
    volume: 0.2,
  };
  let portraitJob = (
    await request("/api/renders", {
      method: "POST",
      body: { project: portrait },
    })
  ).body;
  for (
    let i = 0;
    i < 180 && !["complete", "failed"].includes(portraitJob.status);
    i++
  ) {
    await sleep(200);
    portraitJob = (await request("/api/renders/" + portraitJob.id)).body;
  }
  assert.equal(portraitJob.status, "complete", portraitJob.error);
  const portraitFile = path.join(temp, "exports", portraitJob.id + ".mp4");
  const portraitInfo = spawnSync(
    ffmpeg,
    ["-hide_banner", "-i", portraitFile, "-f", "null", "-"],
    { encoding: "utf8", windowsHide: true },
  );
  assert.equal(portraitInfo.status, 0);
  assert.match(portraitInfo.stderr, /720x1280/);
  const tailAudio = spawnSync(
    ffmpeg,
    [
      "-hide_banner",
      "-loglevel",
      "error",
      "-ss",
      "1.8",
      "-i",
      portraitFile,
      "-vn",
      "-ar",
      "8000",
      "-f",
      "s16le",
      "pipe:1",
    ],
    { encoding: null, maxBuffer: 1024 * 1024, windowsHide: true },
  );
  assert.equal(tailAudio.status, 0);
  let tailPeak = 0;
  for (let i = 0; i < tailAudio.stdout.length - 1; i += 2)
    tailPeak = Math.max(tailPeak, Math.abs(tailAudio.stdout.readInt16LE(i)));
  assert.ok(
    tailPeak > 200,
    "Music must loop after the original 1.2-second clip ends",
  );
});
