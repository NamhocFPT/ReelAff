import { activeIndex, dimensions, durationInFrames, FPS, linesFromScenes, parseProps, sceneTimeline, wordsForLine } from "./schema";
import { formatPrice, reviewNhanhSchema, transitionStyle } from "./schema";
import type { SceneInput } from "./schema";

const valid = {
  productName: "Bình giữ nhiệt",
  productImage: "products/binh.png",
  voiceAudio: "voice/binh.wav",
  lines: [
    { text: "Đá còn sau 24 giờ", start: 0, end: 2 },
    { text: "Link ở bình luận", start: 2, end: 4 },
  ],
};

describe("ReviewNhanh props", () => {
  it("chấp nhận props hợp lệ và điền mặc định", () => {
    const p = parseProps(valid);
    expect(p.accentColor).toBe("#FFD400");
    expect(p.ctaText).toMatch(/bình luận/);
  });

  it.each([
    ["thiếu tên sản phẩm", { ...valid, productName: "" }],
    ["không có câu thoại", { ...valid, lines: [] }],
    ["end <= start", { ...valid, lines: [{ text: "a", start: 2, end: 1 }] }],
    ["câu sai thứ tự", { ...valid, lines: [valid.lines[1], valid.lines[0]] }],
    ["màu sai định dạng", { ...valid, accentColor: "yellow" }],
  ])("từ chối khi %s", (_name, input) => {
    expect(() => parseProps(input)).toThrow();
  });

  it("tính thời lượng từ câu cuối + đuôi 0.6s", () => {
    expect(durationInFrames(valid)).toBe(Math.ceil(4.6 * FPS));
  });

  it("chia đều từ cho karaoke và tìm từ đang đọc", () => {
    const words = wordsForLine({ text: "một hai ba bốn", start: 0, end: 2 });
    expect(words).toHaveLength(4);
    expect(words[1]).toEqual({ text: "hai", start: 0.5, end: 1 });
    expect(activeIndex(words, 1.2)).toBe(2);
    expect(activeIndex(words, 5)).toBe(-1);
  });
});

describe("ReviewNhanh phân cảnh", () => {
  const scenes: SceneInput[] = [
    { caption: "Mở đầu", narration: "Đá còn sau 24 giờ?", duration: 3, audio: "scene1-v1.wav",
      words: [{ text: "Đá", start: 0, end: 0.5 }, { text: "còn", start: 0.5, end: 1 }] },
    { caption: "Link 👇", narration: "Link ở bình luận", asset: "icon", icon: "👇", duration: 4,
      words: [{ text: "Link", start: 0.2, end: 0.8 }] },
  ];
  const base = { productName: "Bình", productImage: "https://x/a.png", scenes };

  it("nhận scenes không cần lines, điền mặc định aspect + disclosure", () => {
    const p = parseProps(base);
    expect(p.aspect).toBe("9:16");
    expect(p.disclosure).toBe("Video có chứa link tiếp thị liên kết Shopee");
    expect(p.scenes?.[1].asset).toBe("icon");
    expect(p.scenes?.[0].asset).toBe("product");
    expect(parseProps({ ...base, scenes: [{ narration: "a", duration: 3, image: "data:image/png;base64,AA==" }] }).scenes?.[0].image).toMatch(/^data:/);
  });

  it.each([
    ["không có cảnh lẫn câu", { productName: "Bình", productImage: "a.png" }],
    ["cảnh thiếu lời đọc", { ...base, scenes: [{ narration: "", duration: 3 }] }],
    ["cảnh quá dài", { ...base, scenes: [{ narration: "a", duration: 60 }] }],
    ["asset lạ", { ...base, scenes: [{ narration: "a", duration: 3, asset: "logo" }] }],
    ["tỉ lệ lạ", { ...base, aspect: "4:3" }],
  ])("từ chối khi %s", (_name, input) => {
    expect(() => parseProps(input)).toThrow();
  });

  it("thời lượng = tổng các cảnh + đuôi, mốc cảnh nối tiếp", () => {
    expect(durationInFrames(base)).toBe(Math.ceil(7.6 * FPS));
    const tl = sceneTimeline(scenes);
    expect(tl.map((s) => [s.start, s.end])).toEqual([[0, 3], [3, 7]]);
  });

  it("đổi mốc từ trong cảnh sang thời gian tuyệt đối", () => {
    const { lines, words } = linesFromScenes(scenes);
    expect(lines[1]).toEqual({ text: "Link ở bình luận", start: 3, end: 7 });
    expect(words?.[2]).toEqual({ text: "Link", start: 3.2, end: 3.8 });
    expect(linesFromScenes([{ narration: "a", duration: 2 }]).words).toBeUndefined();
  });

  it("kích thước theo tỉ lệ khung hình", () => {
    expect(dimensions("9:16")).toEqual({ width: 1080, height: 1920 });
    expect(dimensions("1:1")).toEqual({ width: 1080, height: 1080 });
    expect(dimensions("16:9")).toEqual({ width: 1920, height: 1080 });
  });

  it("cảnh có mẫu, tư thế, gạch đầu dòng, cảnh nền và bộ nhận diện", () => {
    const ok = reviewNhanhSchema.safeParse({
      productName: "Bình",
      productImage: "data:image/png;base64,AA",
      price: 159000,
      mascot: { color: "#FAD85D", accent: "#2BB673" },
      scenes: [
        { template: "hook", pose: "surprised", narration: "Đá còn không?", duration: 3 },
        { template: "diem_noi_bat", narration: "Gọn", bullets: ["a", "b", "c"], duration: 3, background: { src: "data:video/mp4;base64,AA", kind: "video", duration: 5 } },
      ],
    });
    expect(ok.success).toBe(true);
    if (ok.success) {
      expect(ok.data.scenes?.[0].template).toBe("hook");
      expect(ok.data.mascot?.show).toBe(true);
    }
    expect(reviewNhanhSchema.safeParse({ productName: "B", productImage: "x", scenes: [{ template: "khac", narration: "a", duration: 3 }] }).success).toBe(false);
    expect(reviewNhanhSchema.safeParse({ productName: "B", productImage: "x", scenes: [{ pose: "nhay", narration: "a", duration: 3 }] }).success).toBe(false);
    expect(reviewNhanhSchema.safeParse({ productName: "B", productImage: "x", scenes: [{ narration: "a", duration: 3, bullets: ["1", "2", "3", "4"] }] }).success).toBe(false);
    expect(reviewNhanhSchema.safeParse({ productName: "B", productImage: "x", mascot: { color: "vàng" } }).success).toBe(false);
  });

  it("định dạng giá kiểu Việt Nam", () => {
    expect(formatPrice(159000)).toBe("159.000đ");
    expect(formatPrice(1250000)).toBe("1.250.000đ");
    expect(formatPrice(900)).toBe("900đ");
  });
});

describe("Video nội dung tự do (không sản phẩm)", () => {
  const free = {
    productName: "Ngủ trưa bao lâu là vừa?",
    disclosure: "",
    ctaText: "",
    setting: "living_room",
    friend: { name: "Mây", color: "#7CC6FE", show: true },
    scenes: [
      { template: "talk", caption: "Ngủ trưa bao lâu?", narration: "Vẹt biết hết nè!", duration: 3 },
      { template: "dialogue", speaker: "friend", caption: "Thật hả Vẹt?", narration: "Thật hả Vẹt?", duration: 3 },
      { template: "list_tips", bullets: ["Đặt báo thức"], caption: "Đặt báo thức", narration: "Mẹo một: đặt báo thức.", duration: 3 },
      { template: "fact_card", bullets: ["20 phút"], caption: "là đủ", narration: "Hai mươi phút là đủ.", duration: 3 },
      { template: "qanda", caption: "Ngủ lâu có sao không?", narration: "Ngủ lâu có sao không?", duration: 3 },
      { template: "story", caption: "Hôm qua Vẹt ngủ quên", narration: "Hôm qua Vẹt ngủ quên.", duration: 3 },
    ],
  };

  it("không cần ảnh sản phẩm, không có dòng công khai, nhận bối cảnh + bạn diễn", () => {
    const p = parseProps(free);
    expect(p.productImage).toBe("");
    expect(p.disclosure).toBe("");
    expect(p.setting).toBe("living_room");
    expect(p.friend?.show).toBe(true);
    expect(p.scenes?.[1].speaker).toBe("friend");
  });

  it("từ chối bối cảnh lạ", () => {
    expect(() => parseProps({ ...free, setting: "moon" })).toThrow();
  });
});

describe("ReviewNhanh nhãn dán và nhạc nền", () => {
  const base = { productName: "Bình", scenes: [{ narration: "Xin chào", duration: 3 }] };
  it("nhận nhãn dán + nhạc nền, điền mặc định", () => {
    const p = parseProps({ ...base, music: "music-1.mp3", scenes: [{ ...base.scenes[0], stickers: [{ text: "🔥 Hot" }] }] });
    expect(p.musicVolume).toBe(0.15);
    expect(p.scenes?.[0].stickers?.[0]).toEqual({ text: "🔥 Hot", x: 50, y: 30, size: 1 });
  });
  it.each([
    ["quá 4 nhãn", { scenes: [{ ...base.scenes[0], stickers: Array(5).fill({ text: "a" }) }] }],
    ["nhãn trống", { scenes: [{ ...base.scenes[0], stickers: [{ text: "" }] }] }],
    ["âm lượng > 1", { musicVolume: 2 }],
  ])("từ chối khi %s", (_n, extra) => {
    expect(() => parseProps({ ...base, ...extra })).toThrow();
  });
});

describe("chữ chính của cảnh", () => {
  it("chữ tự viết thắng, chữ cắt cụt thì dùng câu đầy đủ", async () => {
    const { shortLine } = await import("./scenes");
    expect(shortLine({ narration: "Uống một ly nước ngay khi thức dậy.", caption: "Uống nước đúng cách 💧" })).toBe("Uống nước đúng cách 💧");
    expect(shortLine({ narration: "Đặt chai nước trên bàn làm việc.", caption: "Đặt chai nước trên bàn làm…" })).toBe("Đặt chai nước trên bàn làm việc.");
    expect(shortLine({ narration: "Một câu rất dài ".repeat(5), caption: "" })).toMatch(/^Một câu/);
  });
});

describe("chuyển cảnh + kiểu phụ đề", () => {
  it("cut không có hiệu ứng; fade/zoom/slide/wipe chạy rồi về bình thường", () => {
    expect(transitionStyle("cut", 0)).toEqual({});
    expect(transitionStyle("fade", 0).opacity).toBe(0);
    expect(transitionStyle("fade", 20)).toEqual({});
    expect(transitionStyle("slide", 0).transform).toBe("translateX(100%)");
    expect(transitionStyle("zoom", 0).transform).toBe("scale(1.25)");
    expect(transitionStyle("wipe", 0).clipPath).toBe("inset(0 100% 0 0)");
  });
  it("props có transition + textStyle hợp lệ, giá trị lạ bị từ chối", () => {
    const base = { productName: "A", scenes: [{ narration: "Xin chào", duration: 3, transition: "fade", textStyle: { size: 1.2, position: "top" } }] };
    const parsed = parseProps(base);
    expect(parsed.scenes?.[0].textStyle?.outline).toBe("thick");
    expect(() => parseProps({ ...base, scenes: [{ narration: "x", duration: 3, transition: "spin" }] })).toThrow();
  });
});
