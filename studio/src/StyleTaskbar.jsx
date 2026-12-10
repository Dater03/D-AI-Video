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
} from "lucide-react";
import "./style-taskbar.css";

const preferenceKey = "d-video-studio-reference-style-v1";
const sourceRoot =
  "https://github.com/Dater03/D-Video/blob/main/skills/directing-stickman-videos/references/";
const styles = [
  {
    id: "B1",
    name: "Nét vẽ tối giản",
    english: "Minimal Line Art",
    icon: Paintbrush,
    color: "#c6f178",
    description:
      "Nét mảnh, nhân vật biểu cảm và hình ảnh ẩn dụ cho video giải thích.",
    guide: "b1-minimal-handdrawn.md",
  },
  {
    id: "B2",
    name: "Vẽ tay nhiều màu",
    english: "Colorful Hand-Drawn",
    icon: Palette,
    color: "#e7bf91",
    description: "Bối cảnh vẽ tay, màu sắc dịu và những câu chuyện gần gũi.",
    guide: "b2-colorful-handdrawn.md",
  },
  {
    id: "B3",
    name: "TV cổ điển",
    english: "Retro TV",
    icon: Tv,
    color: "#b8cfef",
    description:
      "Hình ảnh đơn sắc, hiệu ứng CRT và không khí truyền hình hoài cổ.",
    guide: "b3-television.md",
  },
  {
    id: "B4",
    name: "Sinh tồn giật gân",
    english: "Survival Thriller",
    icon: Flashlight,
    color: "#e5a691",
    description:
      "Truyện tranh tối màu, nhịp dựng căng thẳng và những tình huống sinh tồn.",
    guide: "b4-survival-storytelling.md",
  },
  {
    id: "B5",
    name: "Avatar dẫn chuyện",
    english: "Avatar Explainer",
    icon: Presentation,
    color: "#cbb7ec",
    description:
      "Nhân vật dẫn chuyện kết hợp các màn diễn giải và hành động minh họa.",
    guide: "b5-character-explainer.md",
  },
  {
    id: "B6",
    name: "Hoạt hình meme",
    english: "Meme Story Animation",
    icon: Zap,
    color: "#efca7e",
    description:
      "Nhân vật meme, chuyển động giàu năng lượng và tình huống gây cười.",
    guide: "b6-dynamic-meme.md",
  },
  {
    id: "B7",
    name: "Sân khấu pixel",
    english: "Pixel Theater",
    icon: Gamepad2,
    color: "#a1d8cc",
    description:
      "Thế giới pixel với chuyển động và khung cảnh được dựng bằng code.",
    guide: "b7-pixel-theater.md",
  },
  {
    id: "B8",
    name: "Thần thoại Hy Lạp",
    english: "Greek Mythology",
    icon: Landmark,
    color: "#dbcf9a",
    description:
      "Nhân vật hoạt hình, bối cảnh cổ đại và câu chuyện thần thoại có chiều sâu.",
    guide: "b8-greek-mythology.md",
  },
  {
    id: "B9",
    name: "Hoạt hình bảng trắng",
    english: "Whiteboard Animation",
    icon: PencilRuler,
    color: "#c7d6bc",
    description:
      "Các nét vẽ xuất hiện tuần tự để minh họa khái niệm, quy trình và so sánh.",
    guide: "b9-live-sketch.md",
  },
];

function initialStyle() {
  try {
    const stored = localStorage.getItem(preferenceKey);
    return styles.some((style) => style.id === stored) ? stored : "B1";
  } catch {
    return "B1";
  }
}

export default function StyleTaskbar() {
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
        <span className="style-engine-note">Preview & xuất: Canvas Engine</span>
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
        <span
          className="style-pipeline-status"
          title="Chọn phong cách để xem mô tả và hướng dẫn. Pipeline B1–B9 chưa được nối vào nút xuất video của Studio."
        >
          Chưa nối pipeline
        </span>
        <a href={sourceRoot + active.guide} target="_blank" rel="noreferrer">
          Hướng dẫn {active.id}
          <ExternalLink size={11} />
        </a>
      </div>
    </section>
  );
}
