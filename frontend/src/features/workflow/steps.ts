import type { StepKey, StepState, StepWho, WorkflowStep } from "@/lib/types";

/** Ai làm bước này: nhãn + màu (Figma: chữ màu trên nền tối). */
export const WHO: Record<StepWho, { label: string; cls: string; hint: string }> = {
  manual: { label: "Bạn làm", cls: "bg-amber/15 text-amber", hint: "Bước này cần bạn chọn hoặc chỉnh tay." },
  auto: { label: "Tự động", cls: "bg-mint/15 text-mint", hint: "Hệ thống tự làm, bạn chỉ cần đợi." },
  auto_check: {
    label: "Tự động, bạn kiểm tra",
    cls: "bg-lilac/15 text-lilac",
    hint: "Hệ thống làm trước, bạn xem lại và sửa nếu cần.",
  },
};

export const STATE: Record<StepState, { label: string; dot: string; ring: string }> = {
  done: { label: "Xong", dot: "bg-green", ring: "ring-green/40" },
  running: { label: "Đang chạy", dot: "bg-violet animate-pulse", ring: "ring-violet/50" },
  needs_you: { label: "Cần bạn", dot: "bg-amber", ring: "ring-amber/60" },
  todo: { label: "Chưa làm", dot: "bg-muted", ring: "ring-surface-2" },
  error: { label: "Lỗi", dot: "bg-danger", ring: "ring-danger/60" },
  locked: { label: "Chưa mở", dot: "bg-surface-2", ring: "ring-surface-2" },
};

export interface StepHelp {
  you: string[]; // bạn làm gì
  auto: string[]; // hệ thống tự làm gì
  time?: string;
  rules?: string[];
  action: string; // nhãn nút "Bước tiếp theo"
}

/** Hướng dẫn chi tiết từng bước (dùng ở thanh tiến trình và trang Hướng dẫn sử dụng). */
export const HELP: Record<StepKey, StepHelp> = {
  idea: {
    you: [
      "Chọn sản phẩm đã lưu (video sản phẩm) hoặc nhập chủ đề (video tự do).",
      "Chọn 1 trong 3–5 ý tưởng Vẹt gợi ý, hoặc bỏ qua ý không hợp.",
    ],
    auto: ["Vẹt lên 3–5 ý tưởng theo hồ sơ kênh và các chủ đề chưa dùng gần đây."],
    time: "Vài giây (có khoá Claude) hoặc tức thì (mẫu có sẵn).",
    action: "Lên ý tưởng",
  },
  script: {
    you: [
      "Chọn 1 trong 2 phương án kịch bản, sửa câu chữ theo ý bạn.",
      "Điền các chỗ [ĐIỀN TRẢI NGHIỆM THẬT] / [KIỂM TRA THÔNG TIN] bằng thông tin bạn đã kiểm chứng, hoặc bỏ đi.",
    ],
    auto: ["Viết 2 kịch bản 15–30 giây với câu mở / kết quen thuộc của kênh, bỏ link và từ cấm."],
    rules: ["Không bịa trải nghiệm, số liệu hay đánh giá.", "Không để link trong lời đọc."],
    action: "Viết kịch bản",
  },
  scenes: {
    you: ["Xem từng cảnh: sửa lời đọc, chữ trên màn hình, mẫu cảnh, tư thế Vẹt, cảnh nền.", "Bấm Duyệt từng cảnh hoặc “Duyệt tất cả”."],
    auto: ["Chia kịch bản thành 4–8 cảnh, tự chọn mẫu cảnh và tư thế linh vật, gợi ý cảnh nền."],
    action: "Duyệt các cảnh",
  },
  media: {
    you: ["Bấm “Tạo video”. Cảnh nào lỗi thì bấm Thử lại riêng cảnh đó."],
    auto: ["Tạo giọng đọc (giọng VieNeu có sẵn), phụ đề chạy theo chữ, ảnh xem trước cho từng cảnh."],
    time: "Khoảng 15–30 giây mỗi cảnh.",
    action: "Tạo giọng & hình",
  },
  render: {
    you: ["Bấm “Dựng video cuối”, xem lại video và tải xuống nếu cần."],
    auto: ["Ghép các cảnh thành video 9:16 có giọng, phụ đề, linh vật và dòng công khai (video sản phẩm)."],
    time: "Khoảng 1 phút.",
    action: "Dựng video",
  },
  review: {
    you: ["Xem hết video, sửa caption nếu muốn, rồi bấm Duyệt hoặc Từ chối (ghi lý do)."],
    auto: ["Soạn sẵn caption theo giọng kênh và bình luận đầu tiên có link tiếp thị."],
    rules: ["Không duyệt = không đăng. Không có video nào tự lên Fanpage khi chưa duyệt."],
    action: "Duyệt video",
  },
  schedule: {
    you: ["Chọn ngày giờ đăng (gợi ý 11:30 hoặc 20:00, giờ Việt Nam), kiểm tra caption và bình luận đầu."],
    auto: ["Gợi ý khung giờ còn trống; chặn khi vượt số Reel/ngày hoặc đặt quá gần nhau."],
    rules: ["Tối đa 2–3 Reel/ngày.", "Link tiếp thị chỉ ở bình luận đầu tiên, không trong caption."],
    action: "Lên lịch đăng",
  },
  publish: {
    you: ["Không cần làm gì. Có thể tạm dừng hàng đợi hoặc bấm “Đăng ngay” (có hỏi lại)."],
    auto: [
      "Tới giờ: đăng Reel lên Fanpage, rồi bình luận link tiếp thị (chỉ video có sản phẩm).",
      "Lỗi mạng thì tự thử lại; chưa kết nối Fanpage thì giữ trong hàng đợi, không đăng.",
      "Đồng bộ báo cáo hoa hồng theo Sub ID ở trang Báo cáo.",
    ],
    action: "Xem hàng đợi",
  },
};

export const STEP_ORDER: { key: StepKey; label: string; who: StepWho }[] = [
  { key: "idea", label: "Ý tưởng", who: "auto_check" },
  { key: "script", label: "Kịch bản", who: "auto_check" },
  { key: "scenes", label: "Phân cảnh", who: "auto_check" },
  { key: "media", label: "Tạo giọng & hình", who: "auto" },
  { key: "render", label: "Dựng video", who: "auto" },
  { key: "review", label: "Duyệt", who: "manual" },
  { key: "schedule", label: "Lên lịch đăng", who: "manual" },
  { key: "publish", label: "Đã đăng / Báo cáo", who: "auto" },
];

/** Tiến trình trước khi có video (đang ở trang lên ý tưởng / viết kịch bản). */
export function preVideoSteps(current: "idea" | "script", href: string): WorkflowStep[] {
  return STEP_ORDER.map((s, i) => {
    const idx = STEP_ORDER.findIndex((x) => x.key === current);
    const state: StepState = i < idx ? "done" : i === idx ? "needs_you" : "locked";
    const detail =
      i === idx
        ? current === "idea"
          ? "Chọn chủ đề / sản phẩm và một ý tưởng."
          : "Chọn kịch bản, điền các chỗ trống, rồi bấm Chia cảnh."
        : i < idx
          ? "Xong."
          : "Mở khi xong các bước trước.";
    return { ...s, state, detail, href: i === idx ? href : "#" };
  });
}
