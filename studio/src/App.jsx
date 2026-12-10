import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  Clapperboard,
  Plus,
  ChevronDown,
  ChevronRight,
  ArrowLeft,
  ArrowUpRight,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  Maximize2,
  Code2,
  LayoutTemplate,
  Layers,
  FolderOpen,
  Settings2,
  Download,
  Undo2,
  Redo2,
  Save,
  Check,
  MoreHorizontal,
  Trash2,
  Copy,
  Type,
  Image as ImageIcon,
  Music2,
  Upload,
  MoveRight,
  GripVertical,
  X,
  LoaderCircle,
  CheckCircle2,
  AlertCircle,
  Film,
  MousePointer2,
  Square,
  UserRound,
  Keyboard,
  SlidersHorizontal,
  Eye,
  FileJson,
  Monitor,
  Smartphone,
  ExternalLink,
  BookOpen,
  Search,
  RotateCcw,
  ArrowDownToLine,
  PanelLeftClose,
} from "lucide-react";
import {
  makeProject,
  makeScene,
  templates,
  uid,
  clone,
  durationOf,
  sceneAt,
} from "../shared/project.js";
import { renderFrame, logicalSize } from "../shared/renderer.js";
import { projectSchema } from "../server/schema.mjs";
import StyleTaskbar from "./StyleTaskbar.jsx";
import PipelinePanel from "./PipelinePanel.jsx";

const icons = {
  text: Type,
  image: ImageIcon,
  shape: Square,
  stickman: UserRound,
};
const names = {
  text: "Văn bản",
  image: "Hình ảnh",
  shape: "Hình khối",
  stickman: "Nhân vật",
};
const animations = [
  ["none", "Không có"],
  ["rise", "Hiện dần"],
  ["pop", "Bật vào"],
  ["float", "Chuyển động nhẹ"],
  ["draw", "Vẽ nét"],
];
const fmt = (t) =>
  `${Math.floor(t / 60)
    .toString()
    .padStart(2, "0")}:${Math.floor(t % 60)
    .toString()
    .padStart(2, "0")}`;
const draftKey = "d-video-studio-draft-v1";
function loadDraft() {
  try {
    const draft = projectSchema.safeParse(
      JSON.parse(localStorage.getItem(draftKey)),
    );
    return draft.success ? draft.data : makeProject();
  } catch {
    return makeProject();
  }
}
const initial = loadDraft();
const imageCache = new Map();
async function preload(project) {
  await document.fonts.ready;
  await Promise.all(
    [
      ...new Set(
        project.scenes.flatMap((s) =>
          s.layers.filter((l) => l.type === "image").map((l) => l.src),
        ),
      ),
    ].map(
      (src) =>
        new Promise((resolve) => {
          if (imageCache.has(src)) return resolve();
          const image = new window.Image();
          image.onload = () => {
            imageCache.set(src, image);
            resolve();
          };
          image.onerror = resolve;
          image.src = src;
        }),
    ),
  );
}
function IconButton({
  icon: Icon,
  label,
  onClick,
  active,
  disabled,
  className = "",
  ...props
}) {
  return (
    <button
      type="button"
      className={`icon-button ${active ? "active" : ""} ${className}`}
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      {...props}
    >
      <Icon size={17} />
    </button>
  );
}
function SceneCanvas({
  project,
  time = 1.3,
  scene,
  selectedId,
  onPointerDown,
  guides = false,
  className = "",
  canvasRef,
}) {
  const localRef = useRef();
  const ref = canvasRef || localRef;
  useEffect(() => {
    let alive = true;
    const draw = () => {
      if (!alive || !ref.current) return;
      const p = scene ? { ...project, scenes: [scene] } : project;
      renderFrame(ref.current.getContext("2d"), p, time, {
        images: imageCache,
        selectedId,
        guides,
      });
    };
    draw();
    preload(project).then(draw);
    return () => {
      alive = false;
    };
  }, [project, scene, time, selectedId, guides]);
  const { width, height } = logicalSize(project);
  return (
    <canvas
      ref={ref}
      width={width}
      height={height}
      className={className}
      onPointerDown={onPointerDown}
      aria-label="Khung xem trước video"
    />
  );
}
function Field({ label, children, className = "" }) {
  return (
    <label className={`field ${className}`}>
      <span>{label}</span>
      {children}
    </label>
  );
}
function Modal({ title, subtitle, children, onClose, wide = false }) {
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        className={`modal ${wide ? "wide" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <header>
          <div>
            <h2>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <IconButton icon={X} label="Đóng" onClick={onClose} />
        </header>
        {children}
      </section>
    </div>
  );
}

export default function App() {
  const [project, setProject] = useState(initial),
    [sceneId, setSceneId] = useState(initial.scenes[0].id),
    [selectedId, setSelectedId] = useState(null),
    [time, setTime] = useState(1.25),
    [playing, setPlaying] = useState(false);
  const [health, setHealth] = useState(null),
    [error, setError] = useState(""),
    [toast, setToast] = useState(""),
    [saving, setSaving] = useState(false),
    [saved, setSaved] = useState(false),
    [projects, setProjects] = useState([]);
  const [history, setHistory] = useState([]),
    [future, setFuture] = useState([]),
    [tab, setTab] = useState("scenes"),
    [view, setView] = useState("preview"),
    [modal, setModal] = useState(null),
    [muted, setMuted] = useState(false),
    [guides, setGuides] = useState(false),
    [zoom, setZoom] = useState(100);
  const [code, setCode] = useState(""),
    [codeError, setCodeError] = useState(""),
    [job, setJob] = useState(null),
    [newRatio, setNewRatio] = useState("16:9"),
    [templateId, setTemplateId] = useState("story"),
    [newName, setNewName] = useState(""),
    [assets, setAssets] = useState([]),
    [uploading, setUploading] = useState(false),
    [query, setQuery] = useState(""),
    [pipelineStyle, setPipelineStyle] = useState(null);
  const currentProject = useRef(project),
    exportSnapshot = useRef(null);
  currentProject.current = project;
  const stageRef = useRef(),
    canvasRef = useRef(),
    fileRef = useRef(),
    importRef = useRef(),
    uploadKind = useRef("image"),
    drag = useRef(null),
    voiceRef = useRef(),
    musicRef = useRef(),
    playingRef = useRef(playing);
  const total = durationOf(project),
    sceneIndex = Math.max(
      0,
      project.scenes.findIndex((s) => s.id === sceneId),
    ),
    scene = project.scenes[sceneIndex],
    selected = scene.layers.find((l) => l.id === selectedId);
  const starts = project.scenes.map((_, i) =>
    project.scenes.slice(0, i).reduce((sum, s) => sum + s.duration, 0),
  );
  const notice = (message) => {
    setToast(message);
  };
  async function api(url, options = {}) {
    const headers = {
      ...(options.body instanceof FormData
        ? {}
        : { "Content-Type": "application/json" }),
      ...(health ? { "X-Studio-Token": health.token } : {}),
      ...options.headers,
    };
    const response = await fetch(url, { ...options, headers });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error || "Không thể kết nối Studio");
    return body;
  }
  useEffect(() => {
    fetch("/api/health")
      .then((r) => r.json())
      .then(setHealth)
      .catch(() =>
        setError(
          "Không kết nối được máy chủ Studio. Hãy kiểm tra cửa sổ khởi chạy.",
        ),
      );
    fetch("/api/projects")
      .then((r) => r.json())
      .then(setProjects)
      .catch(() => {});
  }, []);
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(draftKey, JSON.stringify(project));
      } catch {
        setError("Bộ nhớ trình duyệt đã đầy. Hãy lưu dự án vào máy.");
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [project]);
  useEffect(() => {
    if (time > total) {
      setTime(Math.max(0, total - 0.01));
      setSceneId(project.scenes.at(-1).id);
    }
  }, [total]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 3200);
    return () => clearTimeout(timer);
  }, [toast]);
  function replace(next, { remember = true } = {}) {
    if (remember) {
      setHistory((h) => [...h.slice(-39), clone(project)]);
      setFuture([]);
    }
    setProject(next);
    setSaved(false);
  }
  function update(fn) {
    const next = clone(project);
    fn(next);
    replace(next);
  }
  function updateScene(fn) {
    update((p) => fn(p.scenes[sceneIndex]));
  }
  function updateLayer(patch) {
    if (selected)
      updateScene((s) =>
        Object.assign(
          s.layers.find((l) => l.id === selectedId),
          patch,
        ),
      );
  }
  function seek(t) {
    setTime(Math.max(0, Math.min(total, t)));
    const active = sceneAt(project, t);
    if (active) setSceneId(active.scene.id);
  }
  function selectScene(id) {
    setPlaying(false);
    const i = project.scenes.findIndex((s) => s.id === id);
    setSceneId(id);
    setSelectedId(null);
    setTime(starts[i] + Math.min(0.9, project.scenes[i].duration / 2));
  }
  function undo() {
    if (!history.length) return;
    const previous = history.at(-1);
    setFuture((f) => [clone(project), ...f]);
    setHistory(history.slice(0, -1));
    setProject(previous);
    setSceneId(
      previous.scenes[Math.min(sceneIndex, previous.scenes.length - 1)].id,
    );
    setSelectedId(null);
    setSaved(false);
  }
  function redo() {
    if (!future.length) return;
    const next = future[0];
    setHistory((h) => [...h, clone(project)]);
    setFuture(future.slice(1));
    setProject(next);
    setSceneId(next.scenes[Math.min(sceneIndex, next.scenes.length - 1)].id);
    setSelectedId(null);
    setSaved(false);
  }
  async function save() {
    if (!health) return;
    setSaving(true);
    setError("");
    const snapshot = project;
    try {
      const existing = projects.some((p) => p.id === snapshot.id),
        result = await api(
          existing ? "/api/projects/" + snapshot.id : "/api/projects",
          { method: existing ? "PUT" : "POST", body: JSON.stringify(snapshot) },
        );
      const unchanged = currentProject.current === snapshot;
      setProject((current) =>
        current === snapshot
          ? result
          : current.id === snapshot.id
            ? { ...current, id: result.id, createdAt: result.createdAt }
            : current,
      );
      setProjects((p) => [
        result,
        ...p.filter((item) => item.id !== result.id),
      ]);
      setSaved(unchanged);
      notice(
        unchanged
          ? "Đã lưu dự án trên máy"
          : "Đã lưu phiên bản trước; thay đổi mới vẫn đang ở bản nháp",
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }
  function addScene() {
    if (project.scenes.length >= 40) return notice("Tối đa 40 cảnh mỗi dự án");
    const next = makeScene(
      project.scenes.length + 1,
      project.height > project.width,
    );
    const start = total;
    update((p) => p.scenes.push(next));
    setSceneId(next.id);
    setTime(start + 1);
    setSelectedId(null);
  }
  function duplicateScene() {
    const copied = clone(scene);
    copied.id = uid();
    copied.name = scene.name + " · bản sao";
    copied.layers.forEach((l) => (l.id = uid()));
    update((p) => p.scenes.splice(sceneIndex + 1, 0, copied));
    setSceneId(copied.id);
    setTime(
      starts[sceneIndex] + scene.duration + Math.min(0.8, copied.duration / 2),
    );
    setSelectedId(null);
  }
  function deleteScene() {
    if (project.scenes.length === 1)
      return notice("Dự án cần ít nhất một cảnh");
    const next = clone(project);
    next.scenes.splice(sceneIndex, 1);
    const index = Math.max(0, sceneIndex - 1),
      target = next.scenes[index];
    replace(next);
    setSceneId(target.id);
    setSelectedId(null);
    setTime(
      next.scenes.slice(0, index).reduce((sum, s) => sum + s.duration, 0) +
        Math.min(0.8, target.duration / 2),
    );
  }
  function addLayer(type, extra = {}) {
    const portrait = project.height > project.width;
    const item = {
      id: uid(),
      type,
      x: portrait ? 100 : 160,
      y: portrait ? 300 : 180,
      w: type === "stickman" ? 230 : 460,
      h: type === "stickman" ? 330 : 160,
      color: "#243029",
      animation: "rise",
      ...(type === "text"
        ? { text: "Viết điều bạn muốn kể", fontSize: 52, fontWeight: 600 }
        : {}),
      ...(type === "shape" ? { shape: "rect", color: "#c6dba1" } : {}),
      ...extra,
    };
    updateScene((s) => s.layers.push(item));
    setSelectedId(item.id);
    setView("preview");
  }
  function removeLayer() {
    if (!selected) return;
    updateScene(
      (s) => (s.layers = s.layers.filter((l) => l.id !== selectedId)),
    );
    setSelectedId(null);
  }
  function duplicateLayer() {
    if (!selected) return;
    const item = {
      ...clone(selected),
      id: uid(),
      x: selected.x + 25,
      y: selected.y + 25,
    };
    updateScene((s) => s.layers.push(item));
    setSelectedId(item.id);
  }
  function onCanvasPointer(event) {
    if (playing) return;
    const rect = canvasRef.current.getBoundingClientRect(),
      logical = logicalSize(project),
      x = ((event.clientX - rect.left) / rect.width) * logical.width,
      y = ((event.clientY - rect.top) / rect.height) * logical.height;
    const layer = [...scene.layers]
      .reverse()
      .find((l) => x >= l.x && x <= l.x + l.w && y >= l.y && y <= l.y + l.h);
    setSelectedId(layer?.id || null);
    if (layer) {
      drag.current = {
        id: layer.id,
        x,
        y,
        originX: layer.x,
        originY: layer.y,
        project: clone(project),
      };
      event.currentTarget.setPointerCapture(event.pointerId);
    }
  }
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    function move(event) {
      if (!drag.current) return;
      const rect = canvas.getBoundingClientRect(),
        logical = logicalSize(project),
        x = ((event.clientX - rect.left) / rect.width) * logical.width,
        y = ((event.clientY - rect.top) / rect.height) * logical.height;
      const next = clone(drag.current.project),
        target = next.scenes[sceneIndex].layers.find(
          (l) => l.id === drag.current.id,
        );
      target.x = Math.round(drag.current.originX + x - drag.current.x);
      target.y = Math.round(drag.current.originY + y - drag.current.y);
      setProject(next);
      setSaved(false);
    }
    function end() {
      if (!drag.current) return;
      setHistory((h) => [...h.slice(-39), drag.current.project]);
      setFuture([]);
      drag.current = null;
    }
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", end);
    canvas.addEventListener("pointercancel", end);
    return () => {
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", end);
      canvas.removeEventListener("pointercancel", end);
    };
  }, [project, sceneIndex, view]);
  useEffect(() => {
    playingRef.current = playing;
    if (!playing) return;
    let frame;
    let last = performance.now();
    const tick = (now) => {
      const dt = (now - last) / 1000;
      last = now;
      setTime((prev) => {
        const next = prev + dt;
        if (next >= total) {
          setPlaying(false);
          return total;
        }
        return next;
      });
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, total]);
  useEffect(() => {
    if (playing) {
      const active = sceneAt(project, time);
      if (active && active.scene.id !== sceneId) {
        setSceneId(active.scene.id);
        setSelectedId(null);
      }
    }
  }, [time, playing]);
  useEffect(() => {
    for (const [kind, ref] of [
      ["voice", voiceRef],
      ["music", musicRef],
    ]) {
      const audio = ref.current;
      if (!audio) continue;
      audio.volume = muted ? 0 : (project.audio[kind]?.volume ?? 1);
      audio.loop = kind === "music";
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        const target =
          kind === "music"
            ? time % audio.duration
            : Math.min(time, audio.duration);
        if (Math.abs(audio.currentTime - target) > 0.3)
          audio.currentTime = target;
      }
      if (playing) audio.play().catch(() => {});
      else audio.pause();
    }
  }, [time, playing, muted, project.audio]);
  function togglePlay() {
    if (!playing && time >= total - 0.03) seek(0);
    setPlaying((v) => !v);
    setSelectedId(null);
  }
  useEffect(() => {
    function key(e) {
      // The Codex pipeline overlay owns the keyboard while it is open.
      if (pipelineStyle) return;
      const edit =
        ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName) ||
        e.target.isContentEditable;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        save();
        return;
      }
      if (edit) return;
      if (e.code === "Space") {
        e.preventDefault();
        togglePlay();
      }
      if ((e.ctrlKey || e.metaKey) && e.key === "z") {
        e.preventDefault();
        e.shiftKey ? redo() : undo();
      }
      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        removeLayer();
      }
      if (e.key === "Escape") {
        setModal(null);
        setSelectedId(null);
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  useEffect(() => {
    if (view === "code") setCode(JSON.stringify(project, null, 2));
  }, [view]);
  function applyCode() {
    try {
      const parsed = projectSchema.parse(JSON.parse(code));
      replace(parsed);
      setSceneId(parsed.scenes[0].id);
      setTime(Math.min(1, parsed.scenes[0].duration / 2));
      setSelectedId(null);
      setCodeError("");
      setView("preview");
      notice("Đã áp dụng mã vào video");
    } catch (e) {
      setCodeError(e.issues?.[0]?.message || e.message);
    }
  }
  function downloadProject() {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(project, null, 2)], {
        type: "application/json",
      }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = project.name.replace(/[^\p{L}\p{N}-]/gu, "_") + ".dvideo.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function importProject(event) {
    try {
      const file = event.target.files[0];
      if (!file) return;
      const parsed = JSON.parse(await file.text());
      if (
        parsed.schemaVersion !== 1 ||
        !Array.isArray(parsed.scenes) ||
        !parsed.scenes.length
      )
        throw new Error("Hãy chọn file dự án Studio .dvideo.json");
      const result = await api("/api/projects", {
        method: "POST",
        body: JSON.stringify(parsed),
      });
      replace(result);
      setProjects((p) => [result, ...p]);
      setSceneId(result.scenes[0].id);
      setTime(1);
      setSelectedId(null);
      setModal(null);
      notice("Đã nhập dự án");
    } catch (e) {
      setError(e.message);
    } finally {
      event.target.value = "";
    }
  }
  function chooseUpload(kind) {
    uploadKind.current = kind;
    fileRef.current.accept =
      kind === "image"
        ? "image/png,image/jpeg,image/webp"
        : ".mp3,.wav,.m4a,.ogg";
    fileRef.current.click();
  }
  async function upload(event) {
    const file = event.target.files[0];
    if (!file) return;
    setUploading(true);
    try {
      const data = new FormData();
      data.append("file", file);
      const media = await api("/api/uploads", { method: "POST", body: data });
      setAssets((a) => [media, ...a]);
      if (uploadKind.current === "image") {
        if (media.kind !== "image") throw new Error("Hãy chọn file hình ảnh");
        addLayer("image", { src: media.src, w: 360, h: 300 });
      } else {
        if (media.kind !== "audio") throw new Error("Hãy chọn file âm thanh");
        update(
          (p) =>
            (p.audio[uploadKind.current] = {
              src: media.src,
              name: media.name,
              volume: uploadKind.current === "music" ? 0.15 : 1,
            }),
        );
      }
      notice("Đã thêm " + media.name);
    } catch (e) {
      setError(e.message);
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  }
  async function exportVideo() {
    setJob(null);
    exportSnapshot.current = clone(project);
    try {
      const next = await api("/api/renders", {
        method: "POST",
        body: JSON.stringify({ project: exportSnapshot.current }),
      });
      setJob(next);
    } catch (e) {
      setJob({ status: "failed", error: e.message });
    }
  }
  useEffect(() => {
    if (!job || !["queued", "rendering"].includes(job.status)) return;
    let cancelled = false;
    const timer = setInterval(() => {
      fetch("/api/renders/" + job.id)
        .then((r) => r.json())
        .then((result) => {
          if (!cancelled) setJob(result);
        })
        .catch(() => {
          if (!cancelled)
            setJob((j) => ({
              ...j,
              status: "failed",
              error: "Mất kết nối máy chủ khi xuất video.",
            }));
        });
    }, 600);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [job?.id, job?.status]);
  function createNew() {
    const next = makeProject(templateId, newRatio);
    if (newName.trim()) next.name = newName.trim();
    replace(next);
    setSceneId(next.scenes[0].id);
    setSelectedId(null);
    setTime(1.25);
    setPlaying(false);
    setModal(null);
    setSaved(false);
    setView("preview");
    notice("Dự án mới đã sẵn sàng");
  }
  const activeTemplate = templates.find((t) => t.id === templateId);
  return (
    <div className="studio-app has-style-taskbar">
      <header className="app-header">
        <button
          className="brand"
          onClick={() => setModal("projects")}
          title="Mở dự án"
        >
          <span className="brand-mark">
            <Clapperboard size={21} />
          </span>
          <span>
            D-Video<span className="brand-light"> Studio</span>
          </span>
          <span className="beta">BETA</span>
        </button>
        <div className="project-breadcrumb">
          <span className="breadcrumb-folder">Không gian làm việc</span>
          <ChevronRight size={13} />
          <input
            aria-label="Tên dự án"
            value={project.name}
            onChange={(e) => update((p) => (p.name = e.target.value))}
            maxLength={120}
          />
          <span
            className={`save-indicator ${saved ? "is-saved" : ""}`}
            title={
              saved ? "Đã lưu vào máy" : "Bản nháp được giữ trong trình duyệt"
            }
          >
            {saved ? <Check size={12} /> : <span className="tiny-dot" />}
            {saved ? "Đã lưu" : "Bản nháp"}
          </span>
        </div>
        <div className="header-actions">
          <IconButton
            icon={Keyboard}
            label="Phím tắt & hướng dẫn"
            onClick={() => setModal("help")}
          />
          <button
            className="button subtle"
            onClick={save}
            disabled={saving || !health}
          >
            {saving ? (
              <LoaderCircle size={15} className="spin" />
            ) : (
              <Save size={15} />
            )}
            <span>Lưu dự án</span>
          </button>
          <button
            className="button primary"
            onClick={() => {
              setPlaying(false);
              setModal("export");
            }}
          >
            <ArrowUpRight size={17} />
            Xuất video
          </button>
          <span className="avatar">D</span>
        </div>
      </header>
      <StyleTaskbar
        codexReady={health ? Boolean(health.codex) : null}
        onOpenPipeline={(styleId) => {
          setPlaying(false);
          setPipelineStyle(styleId);
        }}
      />
      {pipelineStyle && health && (
        <PipelinePanel
          api={api}
          initialStyle={pipelineStyle}
          onClose={() => setPipelineStyle(null)}
        />
      )}
      <aside className="nav-rail">
        <div className="rail-main">
          <IconButton
            icon={Layers}
            label="Cảnh & lớp"
            active={tab === "scenes"}
            onClick={() => setTab("scenes")}
          />
          <IconButton
            icon={ImageIcon}
            label="Tài nguyên"
            active={tab === "assets"}
            onClick={() => setTab("assets")}
          />
          <IconButton
            icon={LayoutTemplate}
            label="Mẫu video"
            onClick={() => {
              setNewName("");
              setModal("new");
            }}
          />
          <div className="rail-divider" />
          <IconButton
            icon={FolderOpen}
            label="Dự án đã lưu"
            onClick={() => setModal("projects")}
          />
        </div>
        <div className="rail-bottom">
          <span
            className={`connection-dot ${health ? "connected" : ""}`}
            title={health ? "Đang chạy local" : "Chưa kết nối"}
          />
          <IconButton
            icon={BookOpen}
            label="Hướng dẫn sử dụng"
            onClick={() => setModal("help")}
          />
        </div>
      </aside>
      <aside className="scene-panel">
        <div className="panel-heading">
          <h2>{tab === "scenes" ? "Cảnh của bạn" : "Tài nguyên"}</h2>
          <span className="count-badge">
            {tab === "scenes" ? project.scenes.length : assets.length + 4}
          </span>
          <IconButton
            icon={Plus}
            label={tab === "scenes" ? "Thêm cảnh" : "Tải hình ảnh lên"}
            onClick={tab === "scenes" ? addScene : () => chooseUpload("image")}
          />
        </div>
        <div className="panel-tabs">
          <button
            className={tab === "scenes" ? "selected" : ""}
            onClick={() => setTab("scenes")}
          >
            Cảnh
          </button>
          <button
            className={tab === "assets" ? "selected" : ""}
            onClick={() => setTab("assets")}
          >
            Thư viện
          </button>
        </div>
        {tab === "scenes" ? (
          <div className="scenes-scroll">
            {project.scenes.map((s, i) => (
              <div
                key={s.id}
                className={`scene-item ${s.id === sceneId ? "selected" : ""}`}
              >
                <button
                  className="scene-select"
                  onClick={() => selectScene(s.id)}
                  aria-label={`Chọn cảnh ${i + 1}: ${s.name}`}
                >
                  <div className="scene-thumb">
                    <SceneCanvas project={project} scene={s} />
                    <span className="scene-number">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <span className="scene-duration">
                      {s.duration.toFixed(1)}s
                    </span>
                  </div>
                  <div className="scene-caption">
                    <span>{s.name}</span>
                    <span className="scene-layer-count">
                      {s.layers.length} lớp
                    </span>
                  </div>
                </button>
                {s.id === sceneId && (
                  <div className="scene-item-actions">
                    <IconButton
                      icon={Copy}
                      label="Nhân đôi cảnh"
                      onClick={duplicateScene}
                    />
                    <IconButton
                      icon={Trash2}
                      label="Xóa cảnh"
                      onClick={deleteScene}
                      disabled={project.scenes.length === 1}
                    />
                  </div>
                )}
              </div>
            ))}
            <button className="add-scene" onClick={addScene}>
              <Plus size={16} />
              Thêm một cảnh mới
            </button>
            <div className="scene-tip">
              <span className="tip-spark">✳</span>
              <p>
                Một ý tưởng cho mỗi cảnh.
                <br />
                Một câu chuyện cho cả video.
              </p>
            </div>
          </div>
        ) : (
          <div className="assets-scroll">
            <button
              className="upload-zone"
              onClick={() => chooseUpload("image")}
            >
              <Upload size={23} />
              <b>{uploading ? "Đang tải lên…" : "Thêm hình ảnh của bạn"}</b>
              <span>PNG, JPG, WebP · tối đa 50 MB</span>
            </button>
            <h3>TỪ THƯ VIỆN D-VIDEO</h3>
            <div className="asset-grid">
              {[
                ["idea-bulb-crayon", "Ý tưởng"],
                ["idea-note-crayon", "Ghi chú"],
                ["camera-handdrawn", "Máy quay"],
                ["youtube-crayon", "Kênh video"],
              ].map(([file, title]) => (
                <button
                  key={file}
                  onClick={() =>
                    addLayer("image", {
                      src: "/bundled/" + file + ".png",
                      w: 240,
                      h: 240,
                    })
                  }
                >
                  <img src={"/bundled/" + file + ".png"} alt={title} />
                  <span>{title}</span>
                </button>
              ))}
            </div>
            {assets.filter((a) => a.kind === "image").length > 0 && (
              <>
                <h3>ĐÃ TẢI LÊN</h3>
                <div className="asset-grid">
                  {assets
                    .filter((a) => a.kind === "image")
                    .map((a) => (
                      <button
                        key={a.src}
                        onClick={() =>
                          addLayer("image", { src: a.src, w: 360, h: 300 })
                        }
                      >
                        <img src={a.src} alt={a.name} />
                        <span>{a.name}</span>
                      </button>
                    ))}
                </div>
              </>
            )}
            <h3>ÂM THANH</h3>
            <button
              className="button full outline"
              onClick={() => {
                setModal("audio");
              }}
            >
              <Music2 size={15} />
              Quản lý âm thanh
            </button>
          </div>
        )}
        <div className="panel-footer">
          <span className="local-badge">
            <span className="tiny-dot" />
            100% trên máy của bạn
          </span>
          <span>v0.1</span>
        </div>
      </aside>
      <main className="editor-main">
        <div className="editor-toolbar">
          <div className="view-switch">
            <button
              className={view === "preview" ? "active" : ""}
              onClick={() => setView("preview")}
            >
              <Eye size={14} />
              Xem trước
            </button>
            <button
              className={view === "code" ? "active" : ""}
              onClick={() => {
                setPlaying(false);
                setCodeError("");
                setView("code");
              }}
            >
              <Code2 size={14} />
              Mã nguồn
            </button>
          </div>
          <div className="toolbar-right">
            <span className="engine-badge">
              <span />
              Canvas Engine
            </span>
            <div className="toolbar-divider" />
            <IconButton
              icon={Undo2}
              label="Hoàn tác (Ctrl+Z)"
              disabled={!history.length}
              onClick={undo}
            />
            <IconButton
              icon={Redo2}
              label="Làm lại (Ctrl+Shift+Z)"
              disabled={!future.length}
              onClick={redo}
            />
            <IconButton
              icon={SlidersHorizontal}
              label="Cài đặt video"
              onClick={() => setModal("settings")}
            />
          </div>
        </div>
        {view === "preview" ? (
          <>
            <div className="canvas-workspace" ref={stageRef}>
              <div className="canvas-label">
                <span>
                  <span className="tiny-dot" />
                  {String(sceneIndex + 1).padStart(2, "0")}
                  <span className="label-separator">/</span>
                  {scene.name}
                </span>
                <span>
                  {project.width} × {project.height}
                </span>
              </div>
              <div
                className={`stage ${project.height > project.width ? "portrait" : ""}`}
                style={{ "--zoom": zoom / 100 }}
              >
                <SceneCanvas
                  canvasRef={canvasRef}
                  project={project}
                  time={Math.min(time, total - 0.001)}
                  selectedId={playing ? null : selectedId}
                  guides={guides}
                  onPointerDown={onCanvasPointer}
                />
              </div>
              <div className="canvas-bottom">
                <span>
                  <MousePointer2 size={12} />
                  Chọn một đối tượng để chỉnh sửa
                </span>
                <div>
                  <button
                    className={guides ? "active" : ""}
                    onClick={() => setGuides((v) => !v)}
                  >
                    Vùng an toàn
                  </button>
                  <button
                    onClick={() => setZoom((z) => (z === 100 ? 85 : 100))}
                  >
                    {zoom}%<ChevronDown size={11} />
                  </button>
                  <IconButton
                    icon={Maximize2}
                    label="Toàn màn hình preview"
                    onClick={() => stageRef.current.requestFullscreen?.()}
                  />
                </div>
              </div>
            </div>
            <div className="player-controls">
              <span className="player-project">
                <Film size={14} />
                {project.scenes.length} cảnh
                <span className="control-dot">·</span>
                {total.toFixed(1)} giây
              </span>
              <div className="playback">
                <IconButton
                  icon={SkipBack}
                  label="Về đầu video"
                  onClick={() => {
                    setPlaying(false);
                    seek(0);
                  }}
                />
                <button
                  className="play-button"
                  onClick={togglePlay}
                  aria-label={playing ? "Tạm dừng" : "Phát video"}
                >
                  {playing ? (
                    <Pause size={17} fill="currentColor" />
                  ) : (
                    <Play size={17} fill="currentColor" />
                  )}
                </button>
                <IconButton
                  icon={SkipForward}
                  label="Đến cảnh tiếp theo"
                  onClick={() =>
                    selectScene(
                      project.scenes[
                        Math.min(sceneIndex + 1, project.scenes.length - 1)
                      ].id,
                    )
                  }
                />
                <span className="time-display">
                  {fmt(time)}
                  <span>/ {fmt(total)}</span>
                </span>
              </div>
              <div className="player-right">
                <span>{project.fps} FPS</span>
                <IconButton
                  icon={muted ? VolumeX : Volume2}
                  label={muted ? "Bật âm thanh" : "Tắt âm thanh"}
                  onClick={() => setMuted((v) => !v)}
                />
              </div>
            </div>
          </>
        ) : (
          <div className="code-workspace">
            <div className="code-toolbar">
              <span>
                <FileJson size={15} />
                project.dvideo.json
              </span>
              <span>Dữ liệu JSON · không thực thi script</span>
              <button className="button primary small" onClick={applyCode}>
                <Check size={14} />
                Áp dụng
              </button>
            </div>
            <textarea
              className="code-editor"
              spellCheck={false}
              aria-label="Mã nguồn JSON của dự án"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
            {codeError && (
              <div className="inline-error">
                <AlertCircle size={15} />
                {codeError}
              </div>
            )}
            <div className="code-note">
              Chỉnh cấu trúc cảnh, lớp và chuyển động. Nhấn Áp dụng để kiểm tra
              trên canvas.
            </div>
          </div>
        )}
        <section className="timeline">
          <div className="timeline-toolbar">
            <div>
              <Layers size={14} />
              <strong>Timeline</strong>
              <span className="timeline-hint">
                Từng khoảnh khắc, theo cách của bạn.
              </span>
            </div>
            <div>
              <button className="text-button" onClick={() => setModal("audio")}>
                <Music2 size={14} />
                Âm thanh
              </button>
              <IconButton
                icon={Plus}
                label="Thêm cảnh vào timeline"
                onClick={addScene}
              />
            </div>
          </div>
          <div className="timeline-body">
            <div className="track-labels">
              <div className="ruler-spacer" />
              <div>
                <Film size={13} />
                Hình ảnh
              </div>
              <div>
                <Type size={13} />
                Phụ đề
              </div>
              <div>
                <Music2 size={13} />
                Âm thanh
              </div>
            </div>
            <div className="tracks-wrap">
              <div className="time-ruler">
                {Array.from(
                  { length: Math.min(11, Math.ceil(total / 2) + 1) },
                  (_, i) => {
                    const value =
                      (i * total) / Math.min(10, Math.ceil(total / 2));
                    return (
                      <button
                        key={i}
                        style={{ left: `${(value / total) * 100}%` }}
                        onClick={() => {
                          setPlaying(false);
                          seek(value);
                        }}
                      >
                        {fmt(value)}
                      </button>
                    );
                  },
                )}
              </div>
              <div className="timeline-tracks">
                <div className="video-track">
                  {project.scenes.map((s, i) => (
                    <button
                      key={s.id}
                      className={`timeline-clip ${s.id === sceneId ? "active" : ""}`}
                      style={{ flex: s.duration }}
                      onClick={() => selectScene(s.id)}
                    >
                      <SceneCanvas project={project} scene={s} />
                      <span>
                        {String(i + 1).padStart(2, "0")}
                        <b>{s.name}</b>
                      </span>
                    </button>
                  ))}
                </div>
                <div className="caption-track">
                  {project.scenes.map((s) => (
                    <button
                      key={s.id}
                      style={{ flex: s.duration }}
                      onClick={() => selectScene(s.id)}
                      title={s.caption}
                    >
                      <Type size={10} />
                      <span>{s.caption || "Thêm phụ đề…"}</span>
                    </button>
                  ))}
                </div>
                <button
                  className={`audio-track ${Object.keys(project.audio).length ? "has-audio" : ""}`}
                  onClick={() => setModal("audio")}
                >
                  {Object.keys(project.audio).length ? (
                    <>
                      <Music2 size={11} />
                      <span>
                        {project.audio.voice?.name || project.audio.music?.name}
                      </span>
                      <div className="waveform">
                        {Array.from({ length: 75 }, (_, i) => (
                          <i
                            key={i}
                            style={{
                              height: 4 + Math.abs(Math.sin(i * 2.3)) * 12,
                            }}
                          />
                        ))}
                      </div>
                    </>
                  ) : (
                    <>
                      <Plus size={11} />
                      <span>Thêm giọng đọc hoặc nhạc nền</span>
                    </>
                  )}
                </button>
                <div
                  className="playhead"
                  style={{ left: `${Math.min(100, (time / total) * 100)}%` }}
                >
                  <span />
                </div>
                <input
                  className="timeline-seek"
                  type="range"
                  min="0"
                  max={total}
                  step="0.01"
                  value={time}
                  aria-label="Vị trí phát video"
                  onChange={(e) => {
                    setPlaying(false);
                    seek(Number(e.target.value));
                  }}
                />
              </div>
            </div>
          </div>
        </section>
      </main>
      <aside className="inspector">
        <div className="inspector-heading">
          <Settings2 size={16} />
          <h2>{selected ? "Thuộc tính" : "Thiết lập cảnh"}</h2>
          {selected && (
            <IconButton
              icon={X}
              label="Bỏ chọn đối tượng"
              onClick={() => setSelectedId(null)}
            />
          )}
        </div>
        <div className="inspector-content">
          {selected ? (
            <>
              <div className="selected-type">
                {React.createElement(icons[selected.type], { size: 16 })}
                <span>{names[selected.type]}</span>
                <div className="selected-actions">
                  <IconButton
                    icon={Copy}
                    label="Nhân đôi đối tượng"
                    onClick={duplicateLayer}
                  />
                  <IconButton
                    icon={Trash2}
                    label="Xóa đối tượng"
                    onClick={removeLayer}
                  />
                </div>
              </div>
              {selected.type === "text" && (
                <>
                  <Field label="Nội dung">
                    <textarea
                      aria-label="Nội dung văn bản"
                      value={selected.text}
                      rows={4}
                      onChange={(e) => updateLayer({ text: e.target.value })}
                    />
                  </Field>
                  <div className="field-row">
                    <Field label="Cỡ chữ">
                      <input
                        type="number"
                        value={selected.fontSize || 52}
                        min={8}
                        max={300}
                        onChange={(e) =>
                          updateLayer({ fontSize: Number(e.target.value) || 8 })
                        }
                      />
                    </Field>
                    <Field label="Độ đậm">
                      <select
                        value={selected.fontWeight || 600}
                        onChange={(e) =>
                          updateLayer({ fontWeight: Number(e.target.value) })
                        }
                      >
                        <option value="400">Thường</option>
                        <option value="500">Vừa</option>
                        <option value="600">Đậm vừa</option>
                        <option value="700">Đậm</option>
                        <option value="800">Rất đậm</option>
                      </select>
                    </Field>
                  </div>
                </>
              )}
              {selected.type === "shape" && (
                <Field label="Hình dạng">
                  <select
                    value={selected.shape}
                    onChange={(e) => updateLayer({ shape: e.target.value })}
                  >
                    <option value="rect">Hình chữ nhật</option>
                    <option value="circle">Hình elip</option>
                    <option value="line">Đường thẳng</option>
                    <option value="arrow">Mũi tên</option>
                  </select>
                </Field>
              )}
              <div className="property-section">
                <h3>VỊ TRÍ & KÍCH THƯỚC</h3>
                <div className="field-row">
                  {["x", "y"].map((k) => (
                    <Field key={k} label={k.toUpperCase()}>
                      <input
                        aria-label={`Vị trí ${k}`}
                        type="number"
                        value={selected[k]}
                        onChange={(e) =>
                          updateLayer({ [k]: Number(e.target.value) })
                        }
                      />
                    </Field>
                  ))}
                </div>
                <div className="field-row">
                  {["w", "h"].map((k) => (
                    <Field key={k} label={k === "w" ? "Rộng" : "Cao"}>
                      <input
                        type="number"
                        min={1}
                        max={4000}
                        value={selected[k]}
                        onChange={(e) =>
                          updateLayer({ [k]: Number(e.target.value) || 1 })
                        }
                      />
                    </Field>
                  ))}
                </div>
              </div>
              <Field label="Màu sắc">
                <div className="color-control">
                  <input
                    type="color"
                    value={selected.color}
                    aria-label="Màu đối tượng"
                    onChange={(e) => updateLayer({ color: e.target.value })}
                  />
                  <span>{selected.color.toUpperCase()}</span>
                </div>
              </Field>
              <Field label="Chuyển động">
                <select
                  aria-label="Chuyển động đối tượng"
                  value={selected.animation}
                  onChange={(e) => updateLayer({ animation: e.target.value })}
                >
                  {animations.map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Bắt đầu sau (giây)">
                <input
                  type="number"
                  min={0}
                  max={30}
                  step={0.1}
                  value={selected.delay || 0}
                  onChange={(e) =>
                    updateLayer({ delay: Number(e.target.value) })
                  }
                />
              </Field>
              <div className="inspector-note">
                <MousePointer2 size={15} />
                <p>Bạn có thể kéo trực tiếp đối tượng trên khung hình.</p>
              </div>
            </>
          ) : (
            <>
              <Field label="Tên cảnh">
                <input
                  aria-label="Tên cảnh"
                  value={scene.name}
                  onChange={(e) =>
                    updateScene((s) => (s.name = e.target.value))
                  }
                  maxLength={120}
                />
              </Field>
              <div className="field-row">
                <Field label="Thời lượng">
                  <div className="input-suffix">
                    <input
                      type="number"
                      aria-label="Thời lượng cảnh"
                      value={scene.duration}
                      min={0.5}
                      max={30}
                      step={0.5}
                      onChange={(e) => {
                        const value = Number(e.target.value);
                        if (value >= 0.5 && value <= 30)
                          updateScene((s) => (s.duration = value));
                      }}
                    />
                    <span>giây</span>
                  </div>
                </Field>
                <Field label="Bắt đầu">
                  <div className="readonly-value">
                    {fmt(starts[sceneIndex])}
                  </div>
                </Field>
              </div>
              <Field label="Màu nền">
                <div className="color-control">
                  <input
                    type="color"
                    value={scene.background}
                    aria-label="Màu nền cảnh"
                    onChange={(e) =>
                      updateScene((s) => (s.background = e.target.value))
                    }
                  />
                  <span>{scene.background.toUpperCase()}</span>
                  <button
                    className="color-reset"
                    title="Nền giấy"
                    onClick={() =>
                      updateScene((s) => (s.background = "#f4f3eb"))
                    }
                  >
                    <RotateCcw size={12} />
                  </button>
                </div>
              </Field>
              <div className="color-swatches">
                {[
                  "#f4f3eb",
                  "#e8edde",
                  "#ece5d8",
                  "#ded5f2",
                  "#e6eef4",
                  "#25352c",
                ].map((c) => (
                  <button
                    key={c}
                    aria-label={`Đổi nền ${c}`}
                    className={scene.background === c ? "active" : ""}
                    style={{ background: c }}
                    onClick={() => updateScene((s) => (s.background = c))}
                  />
                ))}
              </div>
              <div className="property-section">
                <h3>
                  <Type size={12} />
                  PHỤ ĐỀ CẢNH
                </h3>
                <Field label="Nội dung hiển thị">
                  <textarea
                    aria-label="Phụ đề cảnh"
                    value={scene.caption}
                    onChange={(e) =>
                      updateScene((s) => (s.caption = e.target.value))
                    }
                    rows={3}
                    placeholder="Thêm một câu ngắn cho cảnh này…"
                  />
                </Field>
                <p className="field-hint">
                  Phụ đề hiển thị trong toàn bộ cảnh. Chỉnh theo giọng đọc của
                  bạn.
                </p>
              </div>
              <div className="property-section">
                <h3>THÊM VÀO CẢNH</h3>
                <div className="insert-grid">
                  <button onClick={() => addLayer("text")}>
                    <Type size={19} />
                    Văn bản
                  </button>
                  <button onClick={() => addLayer("stickman")}>
                    <UserRound size={19} />
                    Nhân vật
                  </button>
                  <button onClick={() => addLayer("shape")}>
                    <Square size={19} />
                    Hình khối
                  </button>
                  <button onClick={() => chooseUpload("image")}>
                    <ImageIcon size={19} />
                    Hình ảnh
                  </button>
                </div>
              </div>
            </>
          )}
          <div className="property-section layers-section">
            <h3>
              <Layers size={12} />
              CÁC LỚP<span>{scene.layers.length}</span>
            </h3>
            {[...scene.layers].reverse().map((l) => (
              <button
                key={l.id}
                className={`layer-row ${l.id === selectedId ? "selected" : ""}`}
                onClick={() => setSelectedId(l.id)}
              >
                {React.createElement(icons[l.type], { size: 13 })}
                <span>
                  {l.type === "text"
                    ? l.text.replaceAll("\n", " ")
                    : names[l.type]}
                </span>
                <ChevronRight size={11} />
              </button>
            ))}
          </div>
        </div>
        <div className="inspector-footer">
          <Code2 size={13} />
          <span>Được tạo bằng code. Do bạn làm chủ.</span>
        </div>
      </aside>
      {error && (
        <div className="error-banner" role="alert">
          <AlertCircle size={17} />
          <span>{error}</span>
          <IconButton
            icon={X}
            label="Đóng thông báo lỗi"
            onClick={() => setError("")}
          />
        </div>
      )}
      {toast && (
        <div className="toast" role="status">
          <CheckCircle2 size={17} />
          {toast}
        </div>
      )}
      <input type="file" ref={fileRef} hidden onChange={upload} />
      <input
        type="file"
        ref={importRef}
        accept=".json"
        hidden
        onChange={importProject}
      />
      {project.audio.voice && (
        <audio
          ref={voiceRef}
          src={project.audio.voice.src}
          preload="metadata"
        />
      )}
      {project.audio.music && (
        <audio
          ref={musicRef}
          src={project.audio.music.src}
          preload="metadata"
        />
      )}
      {modal === "new" && (
        <Modal
          title="Một câu chuyện mới"
          subtitle="Chọn một điểm bắt đầu. Mọi thứ đều có thể chỉnh sửa."
          onClose={() => setModal(null)}
          wide
        >
          <div className="template-grid">
            {templates.map((t) => (
              <button
                key={t.id}
                className={`template-card ${templateId === t.id ? "selected" : ""}`}
                onClick={() => setTemplateId(t.id)}
              >
                <div className="template-art" style={{ background: t.color }}>
                  <SceneCanvas project={makeProject(t.id)} time={1.6} />
                  <span>{t.kind}</span>
                </div>
                <h3>{t.name}</h3>
                <p>{t.description}</p>
                <span className="template-meta">
                  {t.scenes} cảnh · Canvas
                  {templateId === t.id && <CheckCircle2 size={16} />}
                </span>
              </button>
            ))}
          </div>
          <div className="new-options">
            <Field label="Tên dự án">
              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={activeTemplate.name}
              />
            </Field>
            <Field label="Khung hình">
              <div className="ratio-options">
                <button
                  className={newRatio === "16:9" ? "active" : ""}
                  onClick={() => setNewRatio("16:9")}
                >
                  <Monitor size={16} />
                  16:9
                </button>
                <button
                  className={newRatio === "9:16" ? "active" : ""}
                  onClick={() => setNewRatio("9:16")}
                >
                  <Smartphone size={16} />
                  9:16
                </button>
              </div>
            </Field>
          </div>
          <footer className="modal-footer">
            <span>Không cần API key. Không dùng credit AI.</span>
            <button className="button primary" onClick={createNew}>
              Tạo dự án
              <MoveRight size={16} />
            </button>
          </footer>
        </Modal>
      )}
      {modal === "projects" && (
        <Modal
          title="Không gian làm việc"
          subtitle="Các dự án được lưu trên máy của bạn."
          onClose={() => setModal(null)}
          wide
        >
          <div className="project-modal-toolbar">
            <div className="search-field">
              <Search size={15} />
              <input
                aria-label="Tìm dự án"
                placeholder="Tìm dự án…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <button
              className="button outline"
              onClick={() => importRef.current.click()}
            >
              <Upload size={15} />
              Nhập JSON
            </button>
            <button
              className="button primary"
              onClick={() => {
                setNewName("");
                setModal("new");
              }}
            >
              <Plus size={16} />
              Dự án mới
            </button>
          </div>
          {!projects.length ? (
            <div className="empty-state">
              <FolderOpen size={40} />
              <h3>Mọi câu chuyện đều có điểm bắt đầu.</h3>
              <p>
                Lưu dự án đang mở hoặc tạo một dự án mới.
                <br />
                Bạn luôn có thể quay lại và tiếp tục.
              </p>
              <button
                className="button outline"
                onClick={() => {
                  setModal(null);
                  save();
                }}
              >
                Lưu dự án hiện tại
              </button>
            </div>
          ) : (
            <div className="project-grid">
              {projects
                .filter((p) =>
                  p.name.toLowerCase().includes(query.toLowerCase()),
                )
                .map((p) => (
                  <button
                    className="saved-project"
                    key={p.id}
                    onClick={() => {
                      replace(clone(p));
                      setSceneId(p.scenes[0].id);
                      setSelectedId(null);
                      setTime(1.25);
                      setModal(null);
                      setSaved(true);
                    }}
                  >
                    <SceneCanvas project={p} time={1.5} />
                    <h3>{p.name}</h3>
                    <p>
                      {p.scenes.length} cảnh · {durationOf(p).toFixed(0)} giây
                      <span>
                        {new Date(p.updatedAt).toLocaleDateString("vi-VN")}
                      </span>
                    </p>
                  </button>
                ))}
            </div>
          )}
        </Modal>
      )}
      {modal === "audio" && (
        <Modal
          title="Cho câu chuyện một giọng nói"
          subtitle="Thêm giọng đọc và nhạc nền từ file trên máy."
          onClose={() => setModal(null)}
        >
          {[
            ["voice", "Giọng đọc", "MP3, WAV, M4A hoặc OGG", 1],
            ["music", "Nhạc nền", "Lặp theo thời lượng video", 0.15],
          ].map(([kind, title, detail, fallback]) => (
            <div className="audio-card" key={kind}>
              <div className="audio-card-title">
                <span className="audio-icon">
                  {kind === "voice" ? (
                    <Volume2 size={21} />
                  ) : (
                    <Music2 size={21} />
                  )}
                </span>
                <div>
                  <h3>{title}</h3>
                  <p>{project.audio[kind]?.name || detail}</p>
                </div>
                {project.audio[kind] ? (
                  <IconButton
                    icon={Trash2}
                    label={"Gỡ " + title.toLowerCase()}
                    onClick={() => update((p) => delete p.audio[kind])}
                  />
                ) : (
                  <button
                    className="button outline small"
                    onClick={() => chooseUpload(kind)}
                    disabled={uploading}
                  >
                    <Upload size={14} />
                    {uploading ? "Đang tải…" : "Chọn file"}
                  </button>
                )}
              </div>
              {project.audio[kind] && (
                <div className="volume-control">
                  <Volume2 size={14} />
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step=".01"
                    value={project.audio[kind].volume ?? fallback}
                    aria-label={"Âm lượng " + title.toLowerCase()}
                    onChange={(e) =>
                      update(
                        (p) => (p.audio[kind].volume = Number(e.target.value)),
                      )
                    }
                  />
                  <span>{Math.round(project.audio[kind].volume * 100)}%</span>
                </div>
              )}
            </div>
          ))}
          <div className="info-callout">
            <Volume2 size={18} />
            <p>
              Chỉ có âm thanh khi bạn thêm file. Studio giữ tốc độ giọng đọc và
              trộn nhạc nền ở âm lượng bạn chọn. Sử dụng âm thanh bạn có quyền
              dùng.
            </p>
          </div>
          <footer className="modal-footer">
            <span>Muốn tạo giọng đọc? Có thể dùng skill ElevenLabs.</span>
            <button className="button primary" onClick={() => setModal(null)}>
              Hoàn tất
              <Check size={15} />
            </button>
          </footer>
        </Modal>
      )}
      {modal === "settings" && (
        <Modal
          title="Thiết lập video"
          subtitle="Cấu hình cho dự án đang mở."
          onClose={() => setModal(null)}
        >
          <Field label="Độ phân giải">
            <select
              value={project.width + "x" + project.height}
              onChange={(e) => {
                const [width, height] = e.target.value.split("x").map(Number);
                update((p) => {
                  p.width = width;
                  p.height = height;
                });
              }}
            >
              {(project.width > project.height
                ? [
                    [1280, 720, "HD · 1280 × 720"],
                    [1920, 1080, "Full HD · 1920 × 1080"],
                  ]
                : [
                    [720, 1280, "HD dọc · 720 × 1280"],
                    [1080, 1920, "Full HD dọc · 1080 × 1920"],
                  ]
              ).map(([w, h, label]) => (
                <option key={w} value={w + "x" + h}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Số khung hình mỗi giây">
            <select
              value={project.fps}
              onChange={(e) => update((p) => (p.fps = Number(e.target.value)))}
            >
              <option value="24">24 FPS · Điện ảnh</option>
              <option value="30">30 FPS · Tiêu chuẩn</option>
              <option value="60">60 FPS · Mượt hơn</option>
            </select>
          </Field>
          <label className="toggle-field">
            <span>
              <b>Nền lưới nhẹ</b>
              <small>Một chút chất liệu cho canvas</small>
            </span>
            <input
              type="checkbox"
              checked={project.texture !== false}
              onChange={(e) => update((p) => (p.texture = e.target.checked))}
            />
          </label>
          <div className="info-callout">
            <Monitor size={18} />
            <p>
              Để đổi ngang/dọc, hãy tạo dự án mới với bố cục phù hợp. Tăng độ
              phân giải giữ nguyên bố cục hiện tại.
            </p>
          </div>
          <footer className="modal-footer">
            <button className="button outline" onClick={downloadProject}>
              <FileJson size={15} />
              Tải JSON
            </button>
            <button className="button primary" onClick={() => setModal(null)}>
              Xong
              <Check size={15} />
            </button>
          </footer>
        </Modal>
      )}
      {modal === "export" && (
        <Modal
          title={
            job?.status === "complete"
              ? "Video của bạn đã sẵn sàng"
              : "Đưa câu chuyện ra thế giới"
          }
          subtitle="Xuất video MP4 ngay trên máy của bạn."
          onClose={() => setModal(null)}
        >
          {job?.status === "complete" ? (
            <>
              <video className="export-player" controls src={job.url} />
              <div className="export-success">
                <CheckCircle2 size={19} />
                Đã xuất {exportSnapshot.current?.width || project.width} ×{" "}
                {exportSnapshot.current?.height || project.height} ·{" "}
                {exportSnapshot.current?.fps || project.fps} FPS
              </div>
              <a
                className="button primary full"
                href={job.url}
                download={
                  (exportSnapshot.current?.name || project.name) + ".mp4"
                }
              >
                <Download size={16} />
                Tải video MP4
              </a>
              <button
                className="button subtle full"
                onClick={() => {
                  setJob(null);
                }}
              >
                Xuất lại
              </button>
            </>
          ) : (
            <>
              <div className="export-preview">
                <SceneCanvas
                  project={project}
                  time={Math.min(1.5, total - 0.1)}
                />
                <span>
                  <Film size={15} />
                  {project.name}
                </span>
              </div>
              <div className="export-summary">
                <div>
                  <span>Khung hình</span>
                  <b>
                    {project.width} × {project.height}
                  </b>
                </div>
                <div>
                  <span>Thời lượng</span>
                  <b>{total.toFixed(1)} giây</b>
                </div>
                <div>
                  <span>Định dạng</span>
                  <b>MP4 · H.264</b>
                </div>
                <div>
                  <span>Âm thanh</span>
                  <b>
                    {Object.keys(project.audio).length
                      ? "AAC · Có âm thanh"
                      : "Chưa thêm âm thanh"}
                  </b>
                </div>
              </div>
              {!health?.ffmpeg && (
                <div className="inline-error">
                  <AlertCircle size={15} />
                  FFmpeg chưa sẵn sàng. Xem hướng dẫn trong studio/README.md.
                </div>
              )}
              {job?.status === "failed" && (
                <div className="inline-error">
                  <AlertCircle size={15} />
                  {job.error}
                </div>
              )}
              {["queued", "rendering"].includes(job?.status) ? (
                <div className="export-progress">
                  <div>
                    <LoaderCircle size={16} className="spin" />
                    <span>Đang dựng từng khung hình…</span>
                    <b>{job.progress}%</b>
                  </div>
                  <progress value={job.progress} max="100" />
                  <p>
                    Bạn có thể đóng hộp thoại và tiếp tục chỉnh sửa.
                    <br />
                    Bản xuất giữ dữ liệu tại thời điểm bắt đầu.
                  </p>
                </div>
              ) : (
                <>
                  <div className="info-callout compact">
                    <Code2 size={17} />
                    <p>
                      Xuất bằng Canvas Engine. Các mẫu Studio độc lập với phong
                      cách B1–B9 của repository.
                    </p>
                  </div>
                  <button
                    className="button primary full large"
                    onClick={exportVideo}
                    disabled={!health?.ffmpeg}
                  >
                    <ArrowUpRight size={17} />
                    Xuất video{job?.status === "failed" ? " lại" : ""}
                  </button>
                </>
              )}
            </>
          )}
        </Modal>
      )}
      {modal === "help" && (
        <Modal
          title="Một studio nhỏ. Nhiều khả năng."
          subtitle="Từ ý tưởng đến video, theo từng bước đơn giản."
          onClose={() => setModal(null)}
        >
          <div className="help-steps">
            {[
              [
                "01",
                "Xây câu chuyện",
                "Chọn mẫu, thêm cảnh và viết thông điệp của bạn.",
              ],
              [
                "02",
                "Cho ý tưởng chuyển động",
                "Thêm chữ, nhân vật, ảnh. Chọn lớp để sửa hoặc kéo trên canvas.",
              ],
              [
                "03",
                "Thêm âm thanh và xuất",
                "Tải giọng đọc, nhạc nền. Xem trước rồi xuất video MP4.",
              ],
            ].map(([n, title, text]) => (
              <div key={n}>
                <span>{n}</span>
                <section>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </section>
              </div>
            ))}
          </div>
          <div className="shortcuts">
            <span>
              Phát / tạm dừng<kbd>Space</kbd>
            </span>
            <span>
              Lưu dự án<kbd>Ctrl S</kbd>
            </span>
            <span>
              Hoàn tác<kbd>Ctrl Z</kbd>
            </span>
            <span>
              Xóa lớp đang chọn<kbd>Delete</kbd>
            </span>
          </div>
          <p className="help-note">
            Bản nháp tự giữ trong trình duyệt. “Lưu dự án” ghi vào thư mục
            studio/data. File JSON giữ cấu trúc; nếu chuyển sang máy khác, cần
            chuyển cả media trong data/uploads.
          </p>
          <footer className="modal-footer">
            <button className="button outline" onClick={downloadProject}>
              <FileJson size={15} />
              Tải JSON dự án
            </button>
            <button className="button primary" onClick={() => setModal(null)}>
              Bắt đầu sáng tạo
              <MoveRight size={15} />
            </button>
          </footer>
        </Modal>
      )}
    </div>
  );
}
