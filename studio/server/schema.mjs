import { z } from "zod";
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Màu phải có dạng #RRGGBB");
export const mediaSource = z
  .string()
  .regex(
    /^\/(?:media\/[a-f0-9-]{36}\.(?:png|jpg|jpeg|webp|mp3|wav|m4a|ogg)|bundled\/(?:idea-bulb-crayon|idea-note-crayon|camera-handdrawn|youtube-crayon|open-source-crayon|script-page-crayon|calendar-crayon|clapper-crayon)\.png)$/,
    "Nguồn media không hợp lệ",
  );
const layer = z
  .object({
    id: z.string().uuid(),
    type: z.enum(["text", "shape", "stickman", "image"]),
    x: z.number().min(-2000).max(4000),
    y: z.number().min(-2000).max(4000),
    w: z.number().min(1).max(4000),
    h: z.number().min(1).max(4000),
    color,
    animation: z.enum(["none", "rise", "pop", "float", "draw"]),
    delay: z.number().min(0).max(30).optional(),
    text: z.string().max(2000).optional(),
    fontSize: z.number().min(8).max(300).optional(),
    fontWeight: z.number().int().min(100).max(900).optional(),
    shape: z.enum(["rect", "circle", "line", "arrow"]).optional(),
    src: mediaSource.optional(),
  })
  .strict()
  .superRefine((l, ctx) => {
    if (l.type === "image" && (!l.src || !/\.(png|jpg|jpeg|webp)$/.test(l.src)))
      ctx.addIssue({
        code: "custom",
        message: "Lớp hình ảnh cần một file ảnh hợp lệ",
      });
    if (l.type === "text" && typeof l.text !== "string")
      ctx.addIssue({ code: "custom", message: "Lớp chữ cần có nội dung" });
  });
const audio = z
  .object({
    src: mediaSource.refine(
      (v) => v.startsWith("/media/") && /\.(mp3|wav|m4a|ogg)$/.test(v),
      "Chọn một file âm thanh đã tải lên",
    ),
    name: z.string().max(200),
    volume: z.number().min(0).max(1),
  })
  .strict();
export const pipelineRequestSchema = z
  .object({
    style: z.enum(["B1", "B2", "B3", "B4", "B5", "B6", "B7", "B8", "B9"], {
      message: "Chọn phong cách từ B1 đến B9",
    }),
    ratio: z.enum(["16:9", "9:16"]),
    duration: z
      .number()
      .int()
      .min(10, "Thời lượng tối thiểu 10 giây")
      .max(900, "Thời lượng tối đa 900 giây"),
    language: z.string().trim().min(2).max(40),
    topic: z
      .string()
      .trim()
      .min(3, "Nhập chủ đề, kịch bản hoặc link")
      .max(8000),
    notes: z.string().trim().max(2000).optional(),
    voice: mediaSource
      .refine(
        (v) => v.startsWith("/media/") && /\.(mp3|wav|m4a|ogg)$/.test(v),
        "Giọng đọc phải là file âm thanh đã tải lên",
      )
      .optional(),
  })
  .strict();
export const pipelineMessageSchema = z
  .object({ text: z.string().trim().min(1, "Nhập nội dung trả lời").max(4000) })
  .strict();
export const projectSchema = z
  .object({
    schemaVersion: z.literal(1),
    id: z.string().uuid().optional(),
    name: z.string().trim().min(1).max(120),
    description: z.string().max(2000).optional(),
    width: z.number().int(),
    height: z.number().int(),
    fps: z.union([z.literal(24), z.literal(30), z.literal(60)]),
    texture: z.boolean().optional(),
    audio: z
      .object({ voice: audio.optional(), music: audio.optional() })
      .strict(),
    scenes: z
      .array(
        z
          .object({
            id: z.string().uuid(),
            name: z.string().trim().min(1).max(120),
            duration: z.number().min(0.5).max(30),
            background: color,
            caption: z.string().max(1000),
            layers: z.array(layer).max(100),
          })
          .strict(),
      )
      .min(1)
      .max(40),
    createdAt: z.string().optional(),
    updatedAt: z.string().optional(),
  })
  .strict()
  .superRefine((p, ctx) => {
    if (
      !["1280x720", "1920x1080", "720x1280", "1080x1920"].includes(
        `${p.width}x${p.height}`,
      )
    )
      ctx.addIssue({
        code: "custom",
        message: "Chọn độ phân giải 720p hoặc 1080p, ngang hoặc dọc",
      });
    if (p.scenes.reduce((sum, s) => sum + s.duration, 0) > 180)
      ctx.addIssue({
        code: "custom",
        message: "Bản Studio này hỗ trợ tối đa 180 giây mỗi video",
      });
    const ids = p.scenes.flatMap((s) => [s.id, ...s.layers.map((l) => l.id)]);
    if (new Set(ids).size !== ids.length)
      ctx.addIssue({ code: "custom", message: "ID cảnh và lớp phải duy nhất" });
  });
