import { activeIndex, durationInFrames, FPS, parseProps, wordsForLine } from "./schema";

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
