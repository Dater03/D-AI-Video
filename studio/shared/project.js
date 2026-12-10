export const uid = () => globalThis.crypto.randomUUID();
export const clone = (value) => JSON.parse(JSON.stringify(value));
export const durationOf = (project) =>
  project.scenes.reduce((sum, s) => sum + Number(s.duration), 0);
export function sceneAt(project, time) {
  let start = 0;
  for (let i = 0; i < project.scenes.length; i++) {
    const scene = project.scenes[i];
    if (time < start + scene.duration || i === project.scenes.length - 1)
      return { scene, index: i, start, local: Math.max(0, time - start) };
    start += scene.duration;
  }
}
export const templates = [
  {
    id: "story",
    name: "Một ý tưởng, nhiều khả năng",
    kind: "Explainer",
    color: "#c6f178",
    description: "Nhân vật, nét vẽ và một câu chuyện nhỏ.",
    scenes: 4,
  },
  {
    id: "kinetic",
    name: "Để câu chữ chuyển động",
    kind: "Typography",
    color: "#c6b4ee",
    description: "Chữ lớn. Nhịp nhanh. Thông điệp rõ ràng.",
    scenes: 3,
  },
  {
    id: "launch",
    name: "Giới thiệu điều tiếp theo",
    kind: "Product",
    color: "#f2b493",
    description: "Một sân khấu gọn gàng cho sản phẩm của bạn.",
    scenes: 3,
  },
  {
    id: "blank",
    name: "Bắt đầu từ trang trắng",
    kind: "Canvas",
    color: "#b7d5f3",
    description: "Tự do tạo nên điều gì đó của riêng bạn.",
    scenes: 1,
  },
];
const layer = (type, props = {}) => ({
  id: uid(),
  type,
  x: 100,
  y: 100,
  w: 400,
  h: 200,
  color: "#202724",
  animation: "rise",
  ...props,
});
export function makeScene(index = 1, portrait = false) {
  return {
    id: uid(),
    name: `Cảnh ${String(index).padStart(2, "0")}`,
    duration: 4,
    background: "#f4f3eb",
    caption: "",
    layers: [
      layer("text", {
        text: "Câu chuyện bắt đầu ở đây.",
        x: portrait ? 65 : 95,
        y: portrait ? 180 : 120,
        w: portrait ? 590 : 720,
        h: 160,
        fontSize: portrait ? 58 : 64,
        fontWeight: 700,
      }),
      layer("stickman", {
        x: portrait ? 210 : 850,
        y: portrait ? 500 : 245,
        w: portrait ? 300 : 220,
        h: portrait ? 420 : 310,
        animation: "float",
        color: "#242c24",
      }),
    ],
  };
}
export function makeProject(template = "story", ratio = "16:9") {
  const portrait = ratio === "9:16",
    w = portrait ? 720 : 1280,
    h = portrait ? 1280 : 720;
  const base = {
    schemaVersion: 1,
    id: uid(),
    name: "Một ý tưởng, nhiều khả năng",
    width: w,
    height: h,
    fps: 30,
    audio: {},
    scenes: [],
    updatedAt: new Date().toISOString(),
  };
  const scene = (name, background, caption, layers, duration = 4) => ({
    id: uid(),
    name,
    duration,
    background,
    caption,
    layers,
  });
  const title = (text, extra = {}) =>
    layer("text", {
      text,
      x: portrait ? 65 : 100,
      y: portrait ? 165 : 112,
      w: portrait ? 590 : 760,
      h: 250,
      fontSize: portrait ? 64 : 76,
      fontWeight: 700,
      ...extra,
    });
  const actor = (extra = {}) =>
    layer("stickman", {
      x: portrait ? 240 : 875,
      y: portrait ? 560 : 230,
      w: portrait ? 260 : 230,
      h: portrait ? 370 : 330,
      animation: "float",
      ...extra,
    });
  if (template === "blank") {
    base.name = "Dự án chưa đặt tên";
    base.scenes = [makeScene(1, portrait)];
    return base;
  }
  if (template === "kinetic") {
    base.name = "Để câu chữ chuyển động";
    base.scenes = [
      scene("Một câu hỏi", "#202925", "Điều gì khiến một ý tưởng đáng nhớ?", [
        title("BẮT ĐẦU\nTỪ MỘT\nCÂU HỎI.", {
          color: "#d4f79a",
          fontSize: portrait ? 95 : 102,
          w: portrait ? 600 : 1000,
          y: portrait ? 240 : 105,
        }),
      ]),
      scene("Một nhịp chuyển", "#ded5f2", "Cho câu chữ một nhịp điệu riêng.", [
        title("THÊM MỘT\nCHÚT CHUYỂN ĐỘNG.", {
          fontSize: portrait ? 76 : 88,
          w: portrait ? 590 : 1070,
          y: portrait ? 300 : 160,
          animation: "pop",
        }),
      ]),
      scene("Một điều đọng lại", "#c6f178", "Và để thông điệp ở lại.", [
        title("ĐƠN GIẢN.\nNHƯNG ĐÁNG NHỚ.", {
          fontSize: portrait ? 82 : 96,
          w: portrait ? 590 : 1100,
          y: portrait ? 300 : 160,
        }),
        layer("shape", {
          shape: "line",
          x: 100,
          y: portrait ? 730 : 440,
          w: portrait ? 480 : 760,
          h: 4,
          animation: "draw",
        }),
      ]),
    ];
    return base;
  }
  if (template === "launch") {
    base.name = "Giới thiệu điều tiếp theo";
    base.scenes = [
      scene("Xin chào", "#e6eef4", "Một cách mới để đưa ý tưởng đến gần hơn.", [
        title("Ý tưởng lớn.\nBắt đầu nhỏ."),
        actor({ color: "#38618a" }),
        layer("shape", {
          shape: "circle",
          x: portrait ? 100 : 690,
          y: portrait ? 500 : 100,
          w: 120,
          h: 120,
          color: "#bbd7ec",
          animation: "pop",
        }),
      ]),
      scene(
        "Điểm khác biệt",
        "#f2e8df",
        "Thiết kế, chỉnh sửa, và làm chủ từng khung hình.",
        [
          title("Tạo theo cách\ncủa bạn.", { w: portrait ? 590 : 1000 }),
          layer("shape", {
            shape: "rect",
            x: portrait ? 100 : 170,
            y: portrait ? 520 : 340,
            w: portrait ? 520 : 920,
            h: portrait ? 300 : 170,
            color: "#ecc4a9",
            animation: "pop",
          }),
          layer("text", {
            text: "01  Ý tưởng     02  Chuyển động     03  Thành phẩm",
            x: portrait ? 120 : 200,
            y: portrait ? 600 : 397,
            w: portrait ? 480 : 860,
            h: 180,
            fontSize: portrait ? 32 : 34,
            fontWeight: 600,
          }),
        ],
      ),
      scene("Sẵn sàng", "#253b35", "Điều tiếp theo, bắt đầu từ bạn.", [
        title("SẴN SÀNG\nCHO ĐIỀU TIẾP THEO?", {
          color: "#d4f79a",
          w: portrait ? 590 : 1100,
          fontSize: portrait ? 70 : 87,
          y: portrait ? 320 : 155,
        }),
      ]),
    ];
    return base;
  }
  base.scenes = [
    scene(
      "Một ý tưởng nhỏ",
      "#f4f3eb",
      "Mọi câu chuyện hay đều bắt đầu từ một ý tưởng nhỏ.",
      [
        layer("text", {
          text: "MỘT GÓC NHÌN MỚI",
          x: portrait ? 65 : 102,
          y: portrait ? 140 : 92,
          w: 600,
          h: 40,
          fontSize: 20,
          fontWeight: 600,
          color: "#737c61",
          animation: "none",
        }),
        title("Ý tưởng nhỏ.\nKhả năng lớn.", { y: portrait ? 235 : 150 }),
        actor(),
        layer("shape", {
          shape: "circle",
          x: portrait ? 280 : 925,
          y: portrait ? 450 : 120,
          w: 75,
          h: 75,
          color: "#d1e8a7",
          animation: "pop",
          delay: 0.4,
        }),
        layer("shape", {
          shape: "line",
          x: portrait ? 70 : 105,
          y: portrait ? 460 : 372,
          w: portrait ? 460 : 500,
          h: 6,
          color: "#aacb74",
          animation: "draw",
        }),
      ],
      5,
    ),
    scene(
      "Kết nối những chấm nhỏ",
      "#e8edde",
      "Thử kết nối những điều bạn đã biết.",
      [
        title("Kết nối những\nchấm nhỏ."),
        actor({ x: portrait ? 190 : 190, animation: "rise" }),
        layer("shape", {
          shape: "circle",
          x: portrait ? 450 : 720,
          y: portrait ? 620 : 360,
          w: 100,
          h: 100,
          color: "#b5cb90",
          animation: "pop",
        }),
        layer("shape", {
          shape: "arrow",
          x: portrait ? 285 : 520,
          y: portrait ? 710 : 390,
          w: portrait ? 170 : 170,
          h: 20,
          color: "#6e8950",
          animation: "draw",
        }),
        layer("shape", {
          shape: "circle",
          x: portrait ? 220 : 1010,
          y: portrait ? 910 : 320,
          w: 140,
          h: 140,
          color: "#d4c6a0",
          animation: "float",
        }),
      ],
    ),
    scene(
      "Biến ý tưởng thành hành động",
      "#ece5d8",
      "Rồi cho ý tưởng một chút chuyển động.",
      [
        title("Bắt tay làm.\nTừng chút một."),
        actor({ x: portrait ? 250 : 850, animation: "float" }),
        layer("shape", {
          shape: "rect",
          x: portrait ? 100 : 120,
          y: portrait ? 570 : 370,
          w: portrait ? 450 : 500,
          h: 85,
          color: "#cfba99",
          animation: "pop",
        }),
        layer("text", {
          text: "THỬ  →  CHỈNH  →  TẠO",
          x: portrait ? 125 : 150,
          y: portrait ? 597 : 394,
          w: portrait ? 420 : 470,
          h: 80,
          fontSize: portrait ? 27 : 32,
          fontWeight: 700,
          animation: "rise",
        }),
      ],
    ),
    scene(
      "Câu chuyện của bạn",
      "#25352c",
      "Bây giờ, đến lượt câu chuyện của bạn.",
      [
        title("Câu chuyện\ncủa bạn.\nBắt đầu từ đây.", {
          color: "#d2eea9",
          fontSize: portrait ? 74 : 82,
          w: portrait ? 590 : 870,
          y: portrait ? 230 : 110,
        }),
        actor({
          color: "#d2eea9",
          x: portrait ? 250 : 935,
          y: portrait ? 670 : 260,
          w: portrait ? 220 : 190,
          h: portrait ? 310 : 275,
        }),
      ],
      5,
    ),
  ];
  return base;
}
