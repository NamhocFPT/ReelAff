"use client";

import { RotateCcw } from "lucide-react";
import Link from "next/link";

import { Card } from "@/components/ui/Card";
import { setOnboardingDismissed } from "@/features/onboarding/OnboardingChecklist";
import { HELP, STEP_ORDER, WHO } from "@/features/workflow/steps";
import { StepHelpPanel } from "@/features/workflow/VideoStepper";

const SETUP = [
  { label: "Hồ sơ kênh", href: "/settings?tab=brand#channel", text: "Tên Fanpage, giọng văn, câu mở đầu và kết quen thuộc, các chủ đề chính. AI viết theo hồ sơ này." },
  { label: "Bộ nhận diện", href: "/settings?tab=brand#brand-kit", text: "Màu chủ đạo và linh vật Vẹt dùng trong mọi video." },
  { label: "Kết nối Fanpage (bắt buộc để tự đăng)", href: "/settings?tab=connections#facebook", text: "Page ID + Page Access Token lấy từ developers.facebook.com. Chưa kết nối thì video chỉ nằm trong hàng đợi." },
  { label: "Shopee (tuỳ chọn)", href: "/settings?tab=connections#shopee", text: "Khoá Shopee Affiliate Open API: tìm sản phẩm, tạo link tiếp thị, báo cáo hoa hồng." },
  { label: "Claude (tuỳ chọn)", href: "/settings?tab=connections#anthropic", text: "Khoá Claude để Vẹt lên ý tưởng và viết kịch bản bằng AI. Không có thì dùng mẫu có sẵn." },
  { label: "Pexels / Pixabay (tuỳ chọn)", href: "/settings?tab=video#pexels", text: "Video và ảnh nền miễn phí cho từng cảnh, tự ghi tên tác giả." },
];

const RULES = [
  "Chỉ đăng lên Fanpage qua Facebook Graph API chính thức.",
  "Link tiếp thị chỉ nằm ở bình luận đầu tiên, không ở caption hay lời đọc.",
  "Tối đa 2–3 Reels mỗi ngày (mặc định 2, cách nhau ít nhất 3 giờ).",
  "Không duyệt thì không bao giờ được đăng.",
  "Nội dung trung thực: không bịa trải nghiệm, số liệu, đánh giá; không dùng người thật hay logo Shopee.",
  "Giọng đọc: chỉ giọng có sẵn của VieNeu, không nhái giọng người thật.",
];

/** Trang Hướng dẫn sử dụng: cài đặt ban đầu, 8 bước làm một video, luật đăng. */
export function GuideView() {
  return (
    <div className="max-w-4xl space-y-6">
      <Card title="Bắt đầu: một trang Tạo video" subtitle="Menu Tạo video, nút Tạo video mới hoặc phím N">
        <ol className="list-decimal space-y-1.5 pl-5 text-sm text-muted">
          <li>
            <b className="text-text">Nguồn nội dung</b>: Từ sản phẩm, Chủ đề tự do, Từ video mẫu hoặc Tiếp tục bản nháp. Chọn tự làm từng bước hay tự động 1 bấm, 1 video
            hay hàng loạt.
          </li>
          <li>
            <b className="text-text">Nội dung</b>: AI viết nội dung chính (hoặc máy chạy tự động / hàng loạt). Bấm “Sửa lựa chọn” để đổi bước 1.
          </li>
          <li>Từ Phân cảnh trở đi, video mở ở trang riêng với thanh 8 bước bên dưới. Việc AI dài chạy nền — xem nút “Tác vụ” trên thanh trên.</li>
        </ol>
        <Link href="/create" className="mt-4 inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-full bg-primary px-5 text-sm font-semibold text-on-accent">
          Mở Tạo video
        </Link>
      </Card>
      <Card title="Giọng đọc và nhạc nền" subtitle="Nghe trước khi chọn, nhạc tự chọn theo nội dung">
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted">
          <li>
            Cạnh mọi ô chọn giọng có nút <b className="text-text">Nghe thử</b>: nghe đoạn mẫu của 10 giọng VieNeu, hoặc nghe giọng đọc câu của bạn (tối đa 200 ký tự).
            Gắn sao giọng hay dùng, <b className="text-text">Đặt làm giọng mặc định</b>. Đổi giọng video đã có tiếng: app báo trước số cảnh phải đọc lại.
          </li>
          <li>
            Video mới tự có nhạc nền theo nội dung (chuyện nghiêm túc không dùng nhạc vui, không lặp bài ở video liền nhau); dòng lý do ở Phân cảnh ghi tên bài.
            Tắt trong <b className="text-text">Thư viện nhạc</b> (Kho tài nguyên, trình chỉnh sửa hoặc Tạo video).
          </li>
          <li>
            Thư viện nhạc: 6 danh sách theo tâm trạng, nghe thử, nghe cùng giọng đọc, yêu thích, “Không dùng bài này nữa”, danh sách riêng, tải bài của bạn lên
            (phải xác nhận có quyền dùng). Bài CC BY tự ghi công trong mô tả Fanpage và gói TikTok.
          </li>
        </ul>
        <Link href="/assets" className="mt-4 inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-full bg-surface-2 px-5 text-sm font-semibold">
          Mở Kho tài nguyên
        </Link>
      </Card>
      <Card title="Quy trình một video" subtitle="8 bước, thanh tiến trình ở đầu mỗi video cho biết bạn đang ở đâu">
        <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {STEP_ORDER.map((s, i) => (
            <li key={s.key}>
              <a href={`#step-${s.key}`} className="flex h-full flex-col gap-1 rounded-2xl bg-surface-2 p-3 hover:brightness-125">
                <span className="text-xs text-muted">Bước {i + 1}</span>
                <span className="font-semibold">{s.label}</span>
                <span className={`w-fit rounded-full px-2 py-0.5 text-[11px] font-semibold ${WHO[s.who].cls}`}>{WHO[s.who].label}</span>
              </a>
            </li>
          ))}
        </ol>
        <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-3">
          {Object.values(WHO).map((w) => (
            <div key={w.label} className="rounded-2xl bg-surface-2/50 p-3">
              <dt className={`mb-1 w-fit rounded-full px-2 py-0.5 text-xs font-semibold ${w.cls}`}>{w.label}</dt>
              <dd className="text-muted">{w.hint}</dd>
            </div>
          ))}
        </dl>
      </Card>

      <Card title="Cài đặt ban đầu" subtitle="Làm một lần ở trang Cài đặt">
        <ol className="space-y-3">
          {SETUP.map((s, i) => (
            <li key={s.label} className="flex gap-3 text-sm">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-surface-2 text-xs font-bold">{i + 1}</span>
              <div>
                <Link href={s.href} className="font-semibold hover:text-primary hover:underline">
                  {s.label}
                </Link>
                <p className="text-muted">{s.text}</p>
              </div>
            </li>
          ))}
        </ol>
        <button type="button" onClick={() => setOnboardingDismissed(false)} className="mt-4 inline-flex items-center gap-1.5 text-sm text-primary hover:underline">
          <RotateCcw size={14} /> Hiện lại danh sách “Bắt đầu” ở Tổng quan
        </button>
      </Card>

      {STEP_ORDER.map((s, i) => (
        <section key={s.key} id={`step-${s.key}`} className="scroll-mt-24">
          <Card title={`Bước ${i + 1}. ${s.label}`} subtitle={`${WHO[s.who].label}${HELP[s.key].time ? ` · ${HELP[s.key].time}` : ""}`}>
            <StepHelpPanel step={{ ...s, state: "todo", detail: "", href: "#" }} />
          </Card>
        </section>
      ))}

      <Card title="Hàng đợi đăng hoạt động thế nào">
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted">
          <li>Video dựng xong vào mục “Chờ duyệt”. Bạn xem, sửa caption, rồi Duyệt hoặc Từ chối.</li>
          <li>Video đã duyệt vào mục “Chờ lên lịch”. Chọn giờ (giờ Việt Nam) hoặc bấm một khung giờ gợi ý (11:30, 17:30, 20:00).</li>
          <li>Bộ hẹn giờ kiểm tra mỗi 30 giây. Tới giờ: đăng Reel, rồi bình luận link tiếp thị (chỉ video có sản phẩm).</li>
          <li>Lỗi mạng: tự thử lại sau 5, 10 phút; sau 3 lần thì chuyển sang “Lỗi” kèm lý do tiếng Việt.</li>
          <li>Chưa kết nối Fanpage: video giữ nguyên trong hàng đợi với ghi chú “Chờ kết nối Fanpage”, không đăng gì.</li>
          <li>“Tạm dừng” giữ mọi lịch hẹn nhưng không đăng cho tới khi bạn bấm “Chạy lại”.</li>
          <li>Kho video: video đã đăng chỉ lưu trữ được, không xoá (giữ lịch sử báo cáo).</li>
        </ul>
        <Link href="/queue" className="mt-4 inline-block text-sm font-semibold text-primary hover:underline">
          Mở Hàng đợi đăng →
        </Link>
      </Card>

      <Card title="Luật luôn áp dụng">
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted">
          {RULES.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
