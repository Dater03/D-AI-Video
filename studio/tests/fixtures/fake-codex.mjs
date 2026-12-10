// Stand-in for `codex exec` used by pipeline tests. Emits JSONL like Codex and records each call.
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
if (args[0] === "--version") {
  console.log("codex-cli 0.0.0-fake");
  process.exit(0);
}
const resume = args[1] === "resume";
const out = args[args.indexOf("-o") + 1];
const stdin = fs.readFileSync(0, "utf8");
const cwd = process.cwd();
fs.appendFileSync(
  path.join(cwd, "fake-codex-calls.jsonl"),
  JSON.stringify({
    args,
    stdin,
    cwd,
    ffmpeg: process.env.FFMPEG || null,
    pipeline: process.env.STUDIO_PIPELINE_ID || null,
  }) + "\n",
);
const thread = resume ? args.at(-2) : "11111111-2222-3333-4444-555555555555";
const emit = (event) => process.stdout.write(JSON.stringify(event) + "\n");
emit({ type: "thread.started", thread_id: thread });
emit({ type: "turn.started" });
emit({
  type: "item.completed",
  item: {
    id: "1",
    type: "command_execution",
    command: "node scripts/autopilot.mjs doctor",
    aggregated_output: "ok",
    exit_code: 0,
    status: "completed",
  },
});
if (stdin.includes("CREDITS")) {
  // Mirrors a real Codex 0.166 run on an account without credits.
  emit({
    type: "item.completed",
    item: {
      id: "w",
      type: "error",
      message: "Under-development features enabled",
    },
  });
  emit({
    type: "error",
    message: "Your workspace is out of credits. Add credits to continue.",
  });
  emit({
    type: "turn.failed",
    error: {
      message: "Your workspace is out of credits. Add credits to continue.",
    },
  });
  process.stderr.write("2026-12-10T07:00:00Z INFO noisy log line\n");
  process.exit(1);
}
if (stdin.includes("FAIL")) {
  process.stderr.write("fake failure\n");
  process.exit(3);
}
function finish() {
  fs.mkdirSync(path.join(cwd, "output"), { recursive: true });
  fs.writeFileSync(
    path.join(cwd, "output", "preview.mp4"),
    Buffer.alloc(2048, 1),
  );
  fs.writeFileSync(
    path.join(cwd, "studio-status.json"),
    JSON.stringify({
      stage: resume ? "preview_review" : "script_review",
      summary: "Đã xong",
      preview: "output/preview.mp4",
      final: "../outside.mp4",
      question: "Duyệt?",
    }),
  );
  const message = resume ? "Đã làm bản mẫu." : "Kịch bản đã sẵn sàng để duyệt.";
  emit({
    type: "item.completed",
    item: { id: "2", type: "agent_message", text: message },
  });
  emit({ type: "turn.completed", usage: {} });
  fs.writeFileSync(out, message);
}
if (stdin.includes("SLOW")) setTimeout(finish, 60000);
else finish();
