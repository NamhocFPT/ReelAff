import { Card, PageHeader } from "@/components/ui/Card";

const RULES = [
  "Chỉ đăng lên Fanpage qua Graph API (không đăng trang cá nhân/nhóm).",
  "Tối đa 2–3 Reels mỗi ngày.",
  "Link affiliate đặt ở bình luận đầu tiên.",
  "Mọi video phải được người duyệt trước khi đăng.",
  "Chỉ dùng giọng preset của VieNeu-TTS, không nhân bản giọng người thật.",
];

export default function SettingsPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Cài đặt" description="Khoá API cấu hình trong file .env ở backend (không lưu trên giao diện)" />
      <Card title="Kết nối">
        <ul className="space-y-2 text-sm">
          <li>Claude API: <span className="text-muted">ANTHROPIC_API_KEY</span></li>
          <li>Facebook Fanpage: <span className="text-muted">FB_PAGE_ID, FB_PAGE_TOKEN</span></li>
          <li>Shopee Affiliate Open API: <span className="text-muted">SHOPEE_APP_ID, SHOPEE_SECRET</span></li>
        </ul>
      </Card>
      <Card title="Quy tắc cứng">
        <ul className="list-disc space-y-2 pl-5 text-sm">
          {RULES.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
