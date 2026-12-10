# D-Video Studio local API

This new loopback-only API owns Studio Canvas projects. It does not change or bypass the existing B1–B9 runtimes, approvals, or reference standards. The browser and server share the same declarative scene renderer. JSON projects contain data, never executable code.

All JSON errors use `{ "error": "human readable message" }`. Mutating requests require the session token returned by `GET /api/health` in `X-Studio-Token`. Cross-origin writes are rejected. Paths accepted by the API are generated project IDs or opaque upload names, never arbitrary filesystem paths.

| Method | Path | Contract |
| --- | --- | --- |
| GET | `/api/health` | 200: `{ ok, token, renderer, ffmpeg, version }`; renderer and ffmpeg are local availability booleans. |
| GET | `/api/projects` | 200: array of saved projects, newest first. |
| POST | `/api/projects` | Valid project data → 201 with server-generated ID and timestamps. Invalid fields → 400. |
| PUT | `/api/projects/:id` | Valid project data → 200 with saved project. Unknown ID → 404. Invalid schema → 400. |
| POST | `/api/uploads` | Multipart `file`, max 50 MB; PNG/JPEG/WebP/MP3/WAV/M4A/OGG only → 201 `{ name, src, kind }`; invalid → 400, oversized → 413. |
| GET | `/media/:name` | Uploaded media, only from Studio's upload directory. |
| POST | `/api/renders` | `{ project }` → 202 `{ id, status, progress }`; validates project and media, one concurrent job. Busy → 409; invalid → 400; missing renderer → 503. Snapshot input is not affected by later editor changes. |
| GET | `/api/renders/:id` | 200 `{ id, status, progress, error?, url? }`; status queued/rendering/complete/failed. Unknown → 404. |
| GET | `/exports/:name` | Completed H.264 MP4. Uploaded voice/music mixed as AAC at selected volumes. No audio is synthesized automatically. |

## Code Engine pipeline (B1–B9 via Codex CLI)

Studio starts `codex exec` (first turn) or `codex exec resume <thread>` (later turns) with the `directing-stickman-videos` skill. Each pipeline has its own Codex working folder at `data/pipelines/<id>/project/`. Prompts go to stdin, never into a shell command line. One Codex turn runs at a time. Sandbox: `danger-full-access` by default; set `STUDIO_CODEX_SANDBOX=workspace-write|read-only` to restrict it. `CODEX_BIN` overrides the Codex executable. `FFMPEG`/`FFPROBE` and their folders are passed to Codex.

| Method | Path | Contract |
| --- | --- | --- |
| GET | `/api/pipelines/status` | 200 `{ codex: { available, version }, ffmpeg, ffprobe, skill, skillDependencies, sandbox, busy }`. |
| GET | `/api/pipelines` | 200: pipeline summaries, newest first. |
| POST | `/api/pipelines` | `{ style: B1…B9, ratio: 16:9\|9:16, duration: 10–900, language, topic, notes?, voice? }` → 201 and starts turn 1. `voice` is a `/media/` audio upload, copied to `project/inputs/`. Invalid → 400; another turn running → 409; no Codex → 503. |
| GET | `/api/pipelines/:id` | 200: metadata, turns (user input + Codex final message, status, error), `status_file` (sanitized `studio-status.json`), `media` (MP4/SRT/VTT in the project), `log` (last turn's parsed Codex events). Unknown → 404. |
| POST | `/api/pipelines/:id/messages` | `{ text }` → 202 and resumes the same Codex thread with the user's reply or approval. Running → 409. |
| POST | `/api/pipelines/:id/cancel` | 202 and stops the running Codex process tree; nothing running → 409. |
| GET | `/api/pipelines/:id/file?path=REL` | Serves a media/text file inside that pipeline's project folder only (realpath checked; allowed extensions only). Otherwise 404. |

Codex writes `studio-status.json` (`stage`, `summary`, `preview`, `final`, `question`) at the end of each turn. Paths outside the project are dropped. Approval in Studio means the user's own reply is sent to Codex; Studio never records an approval by itself.

## Project schema (version 1)

`schemaVersion: 1`, `name` (1–120 chars), `width/height` from 1280×720, 1920×1080, 720×1280 or 1080×1920; `fps: 24|30|60`; 1–40 scenes, total runtime <= 180 seconds, <= 100 layers per scene. Each scene has a unique `id`, `name`, `duration` (0.5–30s), hex `background`, optional `caption`, and `layers`.

Layers have a unique `id`, a `type` (`text|stickman|shape|image`), finite `x/y/w/h` in a 1280×720 landscape or 720×1280 portrait design plane, hex `color`, and `animation` (`none|rise|pop|float|draw`). Text has `text`, `fontSize` and `fontWeight`; shapes have `shape` (`rect|circle|line|arrow`); images have `src` from `/media/` or a selected bundled asset. Optional audio tracks `voice/music` have `src`, `name`, and `volume` (0–1).

All output is editable Studio Canvas animation. These templates do not claim to reproduce the approved B-series styles. Projects/uploads/exports are local in `studio/data/` (gitignored). No provider account or billable call is involved.
