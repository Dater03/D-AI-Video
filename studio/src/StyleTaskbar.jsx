import { useEffect, useRef, useState } from "react";
import {
  Paintbrush,
  Palette,
  Tv,
  Flashlight,
  Presentation,
  Zap,
  Gamepad2,
  Landmark,
  PencilRuler,
  ExternalLink,
  Bot,
} from "lucide-react";
import { CODE_ENGINE_STYLES } from "../shared/code-engine.js";
import "./style-taskbar.css";

const preferenceKey = "d-video-studio-reference-style-v1";
const sourceRoot =
  "https://github.com/Dater03/D-Video/blob/main/skills/directing-stickman-videos/references/";
const iconFor = {
  B1: Paintbrush,
  B2: Palette,
  B3: Tv,
  B4: Flashlight,
  B5: Presentation,
  B6: Zap,
  B7: Gamepad2,
  B8: Landmark,
  B9: PencilRuler,
};
const styles = CODE_ENGINE_STYLES.map((s) => ({ ...s, icon: iconFor[s.id] }));

function initialStyle() {
  try {
    const stored = localStorage.getItem(preferenceKey);
    return styles.some((style) => style.id === stored) ? stored : "B1";
  } catch {
    return "B1";
  }
}

export default function StyleTaskbar({ codexReady = null, onOpenPipeline }) {
  const [selected, setSelected] = useState(initialStyle);
  const buttons = useRef([]);
  const active = styles.find((style) => style.id === selected);
  useEffect(() => {
    buttons.current[
      styles.findIndex((style) => style.id === selected)
    ]?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [selected]);
  function choose(id) {
    setSelected(id);
    try {
      localStorage.setItem(preferenceKey, id);
    } catch {
      /* Selection still works without storage. */
    }
  }
  function navigate(event, index) {
    let next;
    if (event.key === "ArrowRight") next = (index + 1) % styles.length;
    if (event.key === "ArrowLeft")
      next = (index - 1 + styles.length) % styles.length;
    if (event.key === "Home") next = 0;
    if (event.key === "End") next = styles.length - 1;
    if (next === undefined) return;
    event.preventDefault();
    choose(styles[next].id);
    buttons.current[next]?.focus();
    buttons.current[next]?.scrollIntoView({
      block: "nearest",
      inline: "nearest",
    });
  }
  return (
    <section className="style-taskbar" aria-label="9 phong cách Code Engine">
      <div className="style-taskbar-heading">
        <div>
          <span className="style-eyebrow">CODE ENGINE</span>
          <h2>Chọn phong cách tham khảo</h2>
          <span className="style-count">9 phong cách</span>
        </div>
        <span className="style-engine-note">
          Canvas Engine · Pipeline B1–B9 qua Codex
        </span>
      </div>
      <div
        className="style-tabs"
        role="tablist"
        aria-label="Phong cách video B1 đến B9"
      >
        {styles.map((style, index) => {
          const Icon = style.icon,
            isSelected = selected === style.id;
          return (
            <button
              key={style.id}
              ref={(element) => {
                buttons.current[index] = element;
              }}
              type="button"
              role="tab"
              id={`style-tab-${style.id}`}
              aria-selected={isSelected}
              aria-controls="style-description"
              tabIndex={isSelected ? 0 : -1}
              title={`${style.id} · ${style.name} — ${style.english}`}
              style={{ "--style-accent": style.color }}
              className={`style-tab ${isSelected ? "selected" : ""}`}
              onClick={() => choose(style.id)}
              onKeyDown={(event) => navigate(event, index)}
            >
              <span className="style-tab-icon">
                <Icon size={17} />
              </span>
              <span className="style-tab-copy">
                <b>{style.id}</b>
                <span>{style.name}</span>
              </span>
            </button>
          );
        })}
      </div>
      <div
        className="style-description"
        id="style-description"
        role="tabpanel"
        aria-labelledby={`style-tab-${selected}`}
      >
        <p>
          <strong>
            {active.id} · {active.english}
          </strong>
          <span>{active.description}</span>
        </p>
        <button
          type="button"
          className={`style-pipeline-status ${codexReady ? "ready" : ""}`}
          disabled={!onOpenPipeline}
          onClick={() => onOpenPipeline?.(active.id)}
          title={
            codexReady === false
              ? "Không tìm thấy Codex CLI trên máy. Mở để xem trạng thái."
              : `Dựng video ${active.id} bằng Codex và skill directing-stickman-videos`
          }
        >
          <Bot size={12} />
          {codexReady === false
            ? "Codex chưa sẵn sàng"
            : `Dựng ${active.id} bằng Codex`}
        </button>
        <a href={sourceRoot + active.guide} target="_blank" rel="noreferrer">
          Hướng dẫn {active.id}
          <ExternalLink size={11} />
        </a>
      </div>
    </section>
  );
}
