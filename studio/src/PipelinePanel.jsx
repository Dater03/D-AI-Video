import { useCallback, useEffect, useRef, useState } from "react";
import {
  Bot,
  Check,
  CircleStop,
  Clapperboard,
  Copy,
  ExternalLink,
  LoaderCircle,
  Mic,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
  Terminal,
  TriangleAlert,
  Upload,
  X,
} from "lucide-react";
import {
  CODE_ENGINE_STYLES,
  PIPELINE_STAGES,
  QUICK_REPLIES,
  styleById,
} from "../shared/code-engine.js";
import "./pipeline.css";

const statusLabels = {
  running: "Codex đang làm",
  waiting: "Chờ bạn trả lời",
  failed: "Lỗi",
  cancelled: "Đã hủy",
};
const stageReply = {
  script_review: "approve-script",
  preview_review: "approve-preview",
  final_review: "accept-final",
};
const fileUrl = (id, item) =>
  `/api/pipelines/${id}/file?path=${encodeURIComponent(item.path || item)}${item.modifiedAt ? `&v=${encodeURIComponent(item.modifiedAt)}` : ""}`;
const timeText = (iso) =>
  iso
    ? new Date(iso).toLocaleString("vi-VN", {
        hour: "2-digit",
        minute: "2-digit",
        day: "2-digit",
        month: "2-digit",
      })
    : "";

function NewRun({ api, status, initialStyle, onCreated }) {
  const [style, setStyle] = useState(initialStyle || "B1"),
    [ratio, setRatio] = useState("16:9"),
    [duration, setDuration] = useState(60),
    [language, setLanguage] = useState("Tiếng Việt"),
    [customLanguage, setCustomLanguage] = useState(""),
    [topic, setTopic] = useState(""),
    [notes, setNotes] = useState(""),
    [voice, setVoice] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const voiceInput = useRef();
  const chosen = styleById(style);
  const ready = status?.codex?.available && !status?.busy;
  async function uploadVoice(file) {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const body = new FormData();
      body.append("file", file);
      const uploaded = await api("/api/uploads", { method: "POST", body });
      if (uploaded.kind !== "audio")
        throw new Error("Chọn file âm thanh MP3, WAV, M4A hoặc OGG");
      setVoice(uploaded);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
      if (voiceInput.current) voiceInput.current.value = "";
    }
  }
  async function start(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const created = await api("/api/pipelines", {
        method: "POST",
        body: JSON.stringify({
          style,
          ratio,
          duration: Number(duration),
          language: language === "custom" ? customLanguage.trim() : language,
          topic,
          ...(notes.trim() ? { notes } : {}),
          ...(voice ? { voice: voice.src } : {}),
        }),
      });
      onCreated(created.id);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="pipeline-new" onSubmit={start}>
      <div className="pipeline-section-title">
        <span>1</span>
        <h3>Chọn phong cách</h3>
      </div>
      <div
        className="pipeline-style-grid"
        role="radiogroup"
        aria-label="Phong cách B1 đến B9"
      >
        {CODE_ENGINE_STYLES.map((s) => (
          <button
            key={s.id}
            type="button"
            role="radio"
            aria-checked={style === s.id}
            className={`pipeline-style ${style === s.id ? "selected" : ""}`}
            style={{ "--style-accent": s.color }}
            onClick={() => setStyle(s.id)}
          >
            <b>{s.id}</b>
            <span>{s.name}</span>
            <small>{s.english}</small>
          </button>
        ))}
      </div>
      <p className="pipeline-style-note">
        <strong>
          {chosen.id} · {chosen.english}.
        </strong>{" "}
        {chosen.description}{" "}
        {chosen.imageApi
          ? "Cần tạo ảnh: Codex dùng công cụ tạo ảnh của phiên nếu có."
          : "Dựng thuần bằng code, không cần API ảnh."}
      </p>

      <div className="pipeline-section-title">
        <span>2</span>
        <h3>Nội dung</h3>
      </div>
      <label className="pipeline-field">
        <span>Chủ đề, kịch bản hoặc link</span>
        <textarea
          rows={4}
          required
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder="Ví dụ: Chuyện gì xảy ra khi bạn luôn nói 'tôi không quan tâm'?"
        />
      </label>
      <div className="pipeline-row">
        <div className="pipeline-field">
          <span>Khung hình</span>
          <div className="pipeline-segment">
            {["16:9", "9:16"].map((r) => (
              <button
                key={r}
                type="button"
                className={ratio === r ? "selected" : ""}
                onClick={() => setRatio(r)}
              >
                {r === "16:9" ? "Ngang 16:9" : "Dọc 9:16"}
              </button>
            ))}
          </div>
        </div>
        <label className="pipeline-field">
          <span>Thời lượng (giây)</span>
          <input
            type="number"
            min={10}
            max={900}
            step={5}
            required
            value={duration}
            onChange={(e) => setDuration(e.target.value)}
          />
        </label>
        <label className="pipeline-field">
          <span>Ngôn ngữ</span>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
          >
            <option>Tiếng Việt</option>
            <option>English</option>
            <option value="custom">Khác…</option>
          </select>
        </label>
        {language === "custom" && (
          <label className="pipeline-field">
            <span>Tên ngôn ngữ</span>
            <input
              required
              minLength={2}
              value={customLanguage}
              onChange={(e) => setCustomLanguage(e.target.value)}
            />
          </label>
        )}
      </div>
      <label className="pipeline-field">
        <span>Ghi chú cho Codex (tùy chọn)</span>
        <textarea
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Giọng điệu, đối tượng xem, nhạc, điều cần tránh…"
        />
      </label>
      <div className="pipeline-field">
        <span>Giọng đọc (tùy chọn)</span>
        <div className="pipeline-voice">
          {voice ? (
            <>
              <Mic size={15} />
              <b>{voice.name}</b>
              <audio controls src={voice.src} />
              <button
                type="button"
                className="button subtle"
                onClick={() => setVoice(null)}
              >
                Bỏ
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="button outline"
                disabled={busy}
                onClick={() => voiceInput.current?.click()}
              >
                <Upload size={14} />
                Tải file giọng đọc
              </button>
              <small>
                Nếu bỏ trống, Codex tự kiểm tra công cụ giọng đọc theo skill và
                báo nếu thiếu.
              </small>
            </>
          )}
          <input
            ref={voiceInput}
            type="file"
            hidden
            accept=".mp3,.wav,.m4a,.ogg,audio/*"
            onChange={(e) => uploadVoice(e.target.files?.[0])}
          />
        </div>
      </div>

      <div className="pipeline-warning">
        <ShieldAlert size={18} />
        <p>
          Codex chạy trên máy với quyền{" "}
          <b>{status?.sandbox || "danger-full-access"}</b>
          {status?.sandbox === "danger-full-access"
            ? " (không sandbox)"
            : ""}{" "}
          và dùng quota Codex của bạn. Mỗi lượt có thể mất nhiều phút. Codex sẽ
          dừng để bạn duyệt kịch bản, duyệt bản mẫu 20 giây, và hỏi trước mọi
          lệnh gọi tốn phí.
        </p>
      </div>
      {!status?.ffprobe && (
        <div className="pipeline-warning soft">
          <TriangleAlert size={18} />
          <p>
            Chưa có FFprobe trên máy. Renderer B1–B4 cần nó. Cài bằng{" "}
            <code>winget install --id Gyan.FFmpeg -e</code> rồi khởi động lại
            Studio.
          </p>
        </div>
      )}
      {error && <p className="pipeline-error">{error}</p>}
      <footer className="pipeline-actions">
        <span>
          {!status?.codex?.available
            ? "Không tìm thấy Codex CLI."
            : status?.busy
              ? "Codex đang chạy một video khác."
              : `Codex ${status.codex.version || ""} sẵn sàng.`}
        </span>
        <button className="button primary" disabled={!ready || busy}>
          {busy ? (
            <LoaderCircle size={15} className="spin" />
          ) : (
            <Bot size={15} />
          )}
          Bắt đầu với Codex
        </button>
      </footer>
    </form>
  );
}

function RunView({ api, id, onChanged }) {
  const [run, setRun] = useState(null),
    [text, setText] = useState(""),
    [sending, setSending] = useState(false),
    [error, setError] = useState(""),
    [showLog, setShowLog] = useState(true);
  const logRef = useRef();
  const load = useCallback(async () => {
    try {
      setRun(await api("/api/pipelines/" + id));
    } catch (e) {
      setError(e.message);
    }
  }, [api, id]);
  useEffect(() => {
    setRun(null);
    setError("");
    load();
  }, [load]);
  const live = Boolean(run?.running || run?.status === "running");
  useEffect(() => {
    if (!live) return;
    const timer = setInterval(load, 2000);
    return () => clearInterval(timer);
  }, [live, load]);
  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [run?.log?.length]);
  if (!run)
    return (
      <div className="pipeline-empty">
        {error ? (
          <p className="pipeline-error">{error}</p>
        ) : (
          <LoaderCircle className="spin" />
        )}
      </div>
    );
  const style = styleById(run.style),
    stage = run.status_file?.stage,
    stageIndex = PIPELINE_STAGES.findIndex(([key]) => key === stage),
    preview = run.status_file?.preview,
    final = run.status_file?.final,
    mp4s = run.media.filter((m) => m.kind === "mp4"),
    featured = final || preview || mp4s[0]?.path,
    featuredItem = mp4s.find((m) => m.path === featured) || featured;
  async function send(message) {
    setSending(true);
    setError("");
    try {
      await api(`/api/pipelines/${id}/messages`, {
        method: "POST",
        body: JSON.stringify({ text: message }),
      });
      setText("");
      await load();
      onChanged();
    } catch (e) {
      setError(e.message);
    } finally {
      setSending(false);
    }
  }
  async function cancel() {
    setError("");
    try {
      await api(`/api/pipelines/${id}/cancel`, { method: "POST", body: "{}" });
      setTimeout(load, 800);
    } catch (e) {
      setError(e.message);
    }
  }
  return (
    <div className="pipeline-run">
      <header className="pipeline-run-head">
        <span
          className="pipeline-badge"
          style={{ "--style-accent": style?.color }}
        >
          {run.style}
        </span>
        <div>
          <h3>{run.title}</h3>
          <p>
            {style?.english} · {run.ratio} · ~{run.duration}s · {run.language}
            {run.voiceFile ? " · giọng đọc tải lên" : ""}
          </p>
        </div>
        <span
          className={`pipeline-status ${run.running ? "running" : run.status}`}
        >
          {run.running && <LoaderCircle size={13} className="spin" />}
          {statusLabels[run.running ? "running" : run.status] || run.status}
        </span>
        {run.running ? (
          <button className="button outline" onClick={cancel}>
            <CircleStop size={14} />
            Hủy lượt
          </button>
        ) : (
          <button className="button subtle" onClick={load} title="Tải lại">
            <RefreshCw size={14} />
          </button>
        )}
      </header>
      <ol className="pipeline-stepper">
        {PIPELINE_STAGES.map(([key, label], index) => (
          <li
            key={key}
            className={
              index < stageIndex
                ? "done"
                : index === stageIndex
                  ? "current"
                  : ""
            }
          >
            <span>{index < stageIndex ? <Check size={11} /> : index + 1}</span>
            {label}
          </li>
        ))}
        {stage === "blocked" && <li className="blocked">Đang bị chặn</li>}
      </ol>
      <div className="pipeline-run-body">
        <section className="pipeline-chat" aria-label="Trao đổi với Codex">
          {run.turns.map((turn) => (
            <div key={turn.n} className="pipeline-turn">
              <div className="pipeline-bubble user">
                <small>Bạn · {timeText(turn.startedAt)}</small>
                <p>{turn.input}</p>
              </div>
              <div className={`pipeline-bubble codex ${turn.status}`}>
                <small>
                  <Bot size={12} /> Codex
                  {turn.endedAt ? ` · ${timeText(turn.endedAt)}` : ""}
                </small>
                {turn.status === "running" ? (
                  <p className="muted">
                    <LoaderCircle size={13} className="spin" /> Đang làm việc…
                    xem nhật ký bên dưới.
                  </p>
                ) : (
                  <>
                    {turn.message && <p>{turn.message}</p>}
                    {turn.status === "cancelled" && (
                      <p className="muted">Lượt này đã bị hủy.</p>
                    )}
                    {turn.error && (
                      <p className="pipeline-error">{turn.error}</p>
                    )}
                  </>
                )}
              </div>
            </div>
          ))}
          {run.error && <p className="pipeline-error">{run.error}</p>}
          {run.status_file?.question && !run.running && (
            <p className="pipeline-question">
              <b>Codex hỏi:</b> {run.status_file.question}
            </p>
          )}
          <div className="pipeline-composer">
            <div className="pipeline-quick">
              {QUICK_REPLIES.map((q) => (
                <button
                  key={q.id}
                  type="button"
                  className={`button ${stageReply[stage] === q.id ? "primary" : "outline"}`}
                  disabled={run.running || sending}
                  onClick={() => send(q.text)}
                  title={q.text}
                >
                  {q.label}
                </button>
              ))}
            </div>
            <div className="pipeline-reply">
              <textarea
                rows={2}
                value={text}
                disabled={run.running || sending}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (
                    e.key === "Enter" &&
                    (e.ctrlKey || e.metaKey) &&
                    text.trim()
                  )
                    send(text);
                }}
                placeholder={
                  run.running
                    ? "Chờ Codex xong lượt này…"
                    : "Trả lời, góp ý hoặc yêu cầu sửa (Ctrl+Enter để gửi)"
                }
              />
              <button
                className="button primary"
                disabled={run.running || sending || !text.trim()}
                onClick={() => send(text)}
              >
                {sending ? (
                  <LoaderCircle size={15} className="spin" />
                ) : (
                  <Send size={15} />
                )}
                Gửi
              </button>
            </div>
            {error && <p className="pipeline-error">{error}</p>}
          </div>
        </section>
        <aside className="pipeline-media">
          {featured ? (
            <figure>
              <figcaption>
                {final === featured
                  ? "Video cuối"
                  : preview === featured
                    ? "Bản mẫu"
                    : "Video mới nhất"}
                <a
                  href={fileUrl(id, featuredItem)}
                  target="_blank"
                  rel="noreferrer"
                >
                  Mở <ExternalLink size={11} />
                </a>
              </figcaption>
              <video
                key={fileUrl(id, featuredItem)}
                controls
                src={fileUrl(id, featuredItem)}
              />
            </figure>
          ) : (
            <div className="pipeline-media-empty">
              <Clapperboard size={26} />
              <p>
                Video bản mẫu và video cuối sẽ hiện ở đây khi Codex tạo xong.
              </p>
            </div>
          )}
          {run.media.length > 0 && (
            <ul className="pipeline-files">
              {run.media.map((m) => (
                <li key={m.path}>
                  <a
                    href={fileUrl(id, m)}
                    target="_blank"
                    rel="noreferrer"
                    title={m.path}
                  >
                    {m.path}
                  </a>
                  <small>{(m.size / 1048576).toFixed(1)} MB</small>
                </li>
              ))}
            </ul>
          )}
          <button
            className="pipeline-path"
            title="Sao chép đường dẫn thư mục dự án"
            onClick={() => navigator.clipboard?.writeText(run.projectDir)}
          >
            <Copy size={12} />
            <span>{run.projectDir}</span>
          </button>
          <details
            open={showLog}
            onToggle={(e) => setShowLog(e.currentTarget.open)}
          >
            <summary>
              <Terminal size={13} /> Nhật ký Codex (lượt {run.turns.at(-1)?.n})
            </summary>
            <div className="pipeline-log" ref={logRef}>
              {run.log.length === 0 && (
                <p className="muted">Chưa có sự kiện.</p>
              )}
              {run.log.map((entry, index) => (
                <div key={index} className={`log-${entry.kind}`}>
                  <pre>{entry.text}</pre>
                  {entry.detail && <pre className="detail">{entry.detail}</pre>}
                </div>
              ))}
            </div>
          </details>
        </aside>
      </div>
    </div>
  );
}

export default function PipelinePanel({ api: appApi, initialStyle, onClose }) {
  // The editor recreates its api helper on every render; keep one stable caller here.
  const apiRef = useRef(appApi);
  apiRef.current = appApi;
  const api = useCallback((...args) => apiRef.current(...args), []);
  const [status, setStatus] = useState(null),
    [runs, setRuns] = useState([]),
    [selected, setSelected] = useState(null),
    [error, setError] = useState("");
  const refresh = useCallback(async () => {
    try {
      const [s, list] = await Promise.all([
        api("/api/pipelines/status"),
        api("/api/pipelines"),
      ]);
      setStatus(s);
      setRuns(list);
    } catch (e) {
      setError(e.message);
    }
  }, [api]);
  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, 5000);
    return () => clearInterval(timer);
  }, [refresh]);
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div
      className="pipeline-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Dựng video B1–B9 bằng Codex"
    >
      <section className="pipeline">
        <header className="pipeline-head">
          <div>
            <span className="style-eyebrow">CODE ENGINE · PIPELINE THẬT</span>
            <h2>Dựng video B1–B9 bằng Codex</h2>
          </div>
          <div className="pipeline-checks">
            <span className={status?.codex?.available ? "ok" : "bad"}>
              Codex{" "}
              {status?.codex?.version?.replace(/^codex-cli\s*/, "") || "—"}
            </span>
            <span className={status?.ffmpeg ? "ok" : "bad"}>FFmpeg</span>
            <span className={status?.ffprobe ? "ok" : "bad"}>FFprobe</span>
            <span
              className={
                status?.skill && status?.skillDependencies ? "ok" : "bad"
              }
            >
              Skill
            </span>
          </div>
          <button
            className="pipeline-close"
            onClick={onClose}
            aria-label="Đóng"
          >
            <X size={18} />
          </button>
        </header>
        <div className="pipeline-body">
          <nav className="pipeline-runs" aria-label="Các phiên dựng video">
            <button
              className={`button ${selected ? "outline" : "primary"} full`}
              onClick={() => setSelected(null)}
            >
              <Plus size={15} />
              Video mới
            </button>
            {runs.length === 0 && <p className="muted">Chưa có phiên nào.</p>}
            {runs.map((r) => (
              <button
                key={r.id}
                className={`pipeline-run-item ${selected === r.id ? "selected" : ""}`}
                onClick={() => setSelected(r.id)}
              >
                <span
                  className="pipeline-badge"
                  style={{ "--style-accent": styleById(r.style)?.color }}
                >
                  {r.style}
                </span>
                <span>
                  <b>{r.title}</b>
                  <small>
                    {r.running
                      ? "Đang chạy"
                      : statusLabels[r.status] || r.status}
                    {r.stage ? ` · ${r.stage}` : ""} · {timeText(r.updatedAt)}
                  </small>
                </span>
              </button>
            ))}
          </nav>
          <main className="pipeline-main">
            {error && <p className="pipeline-error">{error}</p>}
            {selected ? (
              <RunView api={api} id={selected} onChanged={refresh} />
            ) : (
              <NewRun
                api={api}
                status={status}
                initialStyle={initialStyle}
                onCreated={(id) => {
                  setSelected(id);
                  refresh();
                }}
              />
            )}
          </main>
        </div>
      </section>
    </div>
  );
}
