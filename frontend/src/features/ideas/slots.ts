/** Chỗ người dùng phải điền trải nghiệm thật: [ĐIỀN TRẢI NGHIỆM THẬT: ...] (giống backend). */
const SLOT = /\[[^[\]]+\]/g;

export const findSlots = (text: string) => text.match(SLOT) ?? [];

/** Bỏ các chỗ trống (người dùng chọn không điền); dòng chỉ còn chỗ trống thì xoá luôn. */
export const removeSlots = (text: string) =>
  text
    .split("\n")
    .map((l) =>
      l
        .replace(SLOT, "")
        .replace(/\s{2,}/g, " ")
        .replace(/^[\s,;:-]+|[\s,;:-]+$/g, ""),
    )
    .filter(Boolean)
    .join("\n");
