import { sceneAt } from "./project.js";
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = (t) => 1 - Math.pow(1 - clamp(t), 3);
export function logicalSize(project) {
  return project.height > project.width
    ? { width: 720, height: 1280 }
    : { width: 1280, height: 720 };
}
function wrapText(ctx, text, width) {
  const out = [];
  for (const paragraph of String(text || "").split("\n")) {
    let line = "";
    for (const word of paragraph.split(/\s+/)) {
      const next = line ? line + " " + word : word;
      if (ctx.measureText(next).width > width && line) {
        out.push(line);
        line = word;
      } else line = next;
    }
    out.push(line);
  }
  return out;
}
export function layerBox(l) {
  return { x: l.x, y: l.y, w: l.w || 200, h: l.h || 100 };
}
function stickman(ctx, l, t) {
  const w = l.w || 230,
    h = l.h || 330;
  ctx.scale(w / 230, h / 330);
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = l.color;
  ctx.fillStyle = l.color;
  const wave = Math.sin(t * 2.7) * 8;
  const stroke = (points) => {
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for (const point of points.slice(1)) ctx.lineTo(...point);
    ctx.stroke();
  };
  ctx.beginPath();
  ctx.ellipse(110, 65, 44, 48, -0.04, 0, Math.PI * 2);
  ctx.fillStyle = l.color === "#d2eea9" ? "#25352c" : "#f8f8ef";
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = l.color;
  ctx.beginPath();
  ctx.ellipse(100, 62, 2.7, 4.7, 0, 0, 7);
  ctx.ellipse(123, 62, 2.7, 4.7, 0, 0, 7);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(114, 78, 9, 0.1, Math.PI - 0.25);
  ctx.stroke();
  stroke([
    [106, 17],
    [100, 7],
    [94, 6],
  ]);
  stroke([
    [114, 16],
    [121, 5],
    [128, 7],
  ]);
  stroke([
    [111, 114],
    [109, 218],
  ]);
  stroke([
    [110, 144],
    [58, 177],
    [34, 151 + wave],
  ]);
  stroke([
    [110, 144],
    [161, 120],
    [180, 81 - wave],
  ]);
  stroke([
    [109, 218],
    [70, 289],
    [40, 302],
  ]);
  stroke([
    [109, 218],
    [150, 288],
    [183, 289],
  ]);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(182, 73 - wave, 9, 0, Math.PI * 2);
  ctx.stroke();
}
function drawLayer(ctx, l, time, images) {
  const age = time - (l.delay || 0),
    p = ease(age / 0.7);
  if (age < 0) return;
  ctx.save();
  ctx.translate(l.x, l.y);
  if (l.animation === "rise") {
    ctx.translate(0, 35 * (1 - p));
    ctx.globalAlpha = p;
  }
  if (l.animation === "pop") {
    const s = 0.8 + 0.2 * p;
    ctx.translate((l.w || 100) / 2, (l.h || 100) / 2);
    ctx.scale(s, s);
    ctx.translate(-(l.w || 100) / 2, -(l.h || 100) / 2);
    ctx.globalAlpha = p;
  }
  if (l.animation === "float") ctx.translate(0, Math.sin(time * 2.2) * 7 * p);
  ctx.fillStyle = l.color;
  ctx.strokeStyle = l.color;
  if (l.type === "text") {
    const fs = l.fontSize || 52;
    ctx.font = `${l.fontWeight || 600} ${fs}px Studio, Arial, sans-serif`;
    ctx.textBaseline = "top";
    const lines = wrapText(ctx, l.text, l.w || 600);
    lines.forEach((line, i) => ctx.fillText(line, 0, i * fs * 1.2));
  } else if (l.type === "stickman") stickman(ctx, l, time);
  else if (l.type === "image") {
    const img = images?.get(l.src);
    if (img) {
      const scale = Math.min(l.w / img.width, l.h / img.height);
      ctx.drawImage(
        img,
        (l.w - img.width * scale) / 2,
        (l.h - img.height * scale) / 2,
        img.width * scale,
        img.height * scale,
      );
    }
  } else if (l.type === "shape") {
    const w = l.w || 100,
      h = l.h || 100,
      progress = l.animation === "draw" ? p : 1;
    if (l.shape === "circle") {
      ctx.beginPath();
      ctx.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (l.shape === "line" || l.shape === "arrow") {
      ctx.lineWidth = l.shape === "line" ? Math.max(2, h) : 4;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(0, h / 2);
      ctx.lineTo(w * progress, h / 2);
      ctx.stroke();
      if (l.shape === "arrow" && progress > 0.9) {
        ctx.beginPath();
        ctx.moveTo(w - 16, h / 2 - 12);
        ctx.lineTo(w, h / 2);
        ctx.lineTo(w - 16, h / 2 + 12);
        ctx.stroke();
      }
    } else {
      ctx.beginPath();
      ctx.roundRect(0, 0, w * progress, h, 16);
      ctx.fill();
    }
  }
  ctx.restore();
}
export function renderFrame(
  ctx,
  project,
  time,
  { images = new Map(), selectedId = null, guides = false } = {},
) {
  const { width, height } = logicalSize(project);
  const current = sceneAt(project, time);
  if (!current) return;
  const { scene, local } = current;
  ctx.save();
  ctx.scale(ctx.canvas.width / width, ctx.canvas.height / height);
  ctx.fillStyle = scene.background;
  ctx.fillRect(0, 0, width, height);
  // Deterministic paper grid: no random values, wall clocks, or network calls in the painter.
  if (project.texture !== false) {
    ctx.strokeStyle =
      scene.background === "#25352c" || scene.background === "#202925"
        ? "#ffffff08"
        : "#23332106";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x < width; x += 40) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
    }
    for (let y = 0; y < height; y += 40) {
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
    }
    ctx.stroke();
  }
  for (const l of scene.layers) drawLayer(ctx, l, local, images);
  if (scene.caption) {
    const fs = height > width ? 28 : 23;
    ctx.font = `500 ${fs}px Studio, Arial, sans-serif`;
    const lines = wrapText(ctx, scene.caption, width - 130);
    const boxH = lines.length * fs * 1.35 + 22;
    ctx.fillStyle =
      scene.background === "#25352c" || scene.background === "#202925"
        ? "#ffffff10"
        : "#ffffffa6";
    ctx.beginPath();
    ctx.roundRect(45, height - boxH - 32, width - 90, boxH, 12);
    ctx.fill();
    ctx.fillStyle =
      scene.background === "#25352c" || scene.background === "#202925"
        ? "#e8eddf"
        : "#454e42";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    lines.forEach((line, i) =>
      ctx.fillText(line, width / 2, height - boxH - 20 + i * fs * 1.35),
    );
    ctx.textAlign = "left";
  }
  if (guides) {
    ctx.strokeStyle = "#a8c87580";
    ctx.setLineDash([5, 5]);
    ctx.strokeRect(width * 0.05, height * 0.05, width * 0.9, height * 0.9);
    ctx.setLineDash([]);
  }
  if (selectedId) {
    const l = scene.layers.find((v) => v.id === selectedId);
    if (l) {
      ctx.strokeStyle = "#8cae51";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.strokeRect(l.x - 10, l.y - 10, l.w + 20, l.h + 20);
      ctx.setLineDash([]);
      for (const [x, y] of [
        [l.x - 10, l.y - 10],
        [l.x + l.w + 10, l.y - 10],
        [l.x - 10, l.y + l.h + 10],
        [l.x + l.w + 10, l.y + l.h + 10],
      ]) {
        ctx.fillStyle = "#fff";
        ctx.fillRect(x - 4, y - 4, 8, 8);
        ctx.strokeRect(x - 4, y - 4, 8, 8);
      }
    }
  }
  ctx.restore();
}
