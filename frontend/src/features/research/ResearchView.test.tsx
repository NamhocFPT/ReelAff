import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";

import type { ChannelReport, ResearchOptions, ScriptScoreResult } from "@/lib/types";
import { routeFetch } from "@/test/fixtures";

import { ResearchView } from "./ResearchView";
import { ScriptScore } from "./ScriptScore";

afterEach(() => vi.unstubAllGlobals());

const options = (connected = true, ai = true): ResearchOptions => ({
  connected,
  ai,
  gemini: ai,
  cost: { videos: 101, niche: 102, keyword: 102, channel: 3, compare_each: 3, video: 2 },
  units_today: 300,
  daily_quota: 10000,
});

const meta = { cached: false, units_used: 102, units_today: 402, daily_quota: 10000, history_id: 1 };
const vid = (id: string, views: number) => ({
  video_id: id, title: `Mẹo ${id}`, channel: "Kênh Nhỏ", published_at: new Date().toISOString(), views, likes: 10, comments: 1,
  duration_s: 40, views_per_hour: 100, thumb_url: "", url: `https://www.youtube.com/shorts/${id}`, is_short: true, engagement: 2.5,
}); // prettier-ignore

const channel = (title: string, subs: number): ChannelReport => ({
  channel: { channel_id: `UC${title}`, title, handle: "@x", subscribers: subs, hidden_subs: false, views: 1, videos: 3, country: "VN", created_at: "", thumb_url: "", uploads: "UU", url: "https://youtube.com/@x" },
  sample: 2, avg_views: 5000, median_views: 5000, avg_engagement: 2, uploads_per_week: 3.5, shorts_share: 50, avg_short_seconds: 40,
  views_per_sub: 2.5, hours_vn: Array.from({ length: 24 }, (_, h) => (h === 19 ? 2 : 0)), weekdays_vn: [0, 0, 2, 0, 0, 0, 0],
  weekday_labels: ["T2", "T3", "T4", "T5", "T6", "T7", "CN"], best_hours_vn: [19], best_weekday: "T4", top_videos: [],
  audience_estimate: { label: "Ước tính từ tín hiệu công khai", hints: ["100% tiêu đề tiếng Việt"], note: "Chỉ xem được cho kênh của chính bạn (YouTube Analytics API)." },
}); // prettier-ignore

const score: ScriptScoreResult = {
  hook: { score: 4, comment: "Mở chậm", fixes: ["Vào thẳng vấn đề"] },
  pacing: { score: 7, comment: "", fixes: [] },
  structure: { score: 6, comment: "", fixes: [] },
  ending: { score: 5, comment: "", fixes: [] },
  retention_risks: ["Câu 2 dài"],
  better_hook: "Đừng rửa chảo kiểu này nữa!",
  summary: "",
  overall: 5.2,
  provider: "gemini",
  history_id: 3,
};

it("chưa có khoá YouTube: chỉ đường tới Cài đặt, riêng chấm kịch bản vẫn dùng được", async () => {
  routeFetch({ "GET /api/research/options": options(false) });
  render(<ResearchView />);
  expect(await screen.findByText(/Thêm khoá YouTube Data API/)).toBeInTheDocument();
  await userEvent.click(screen.getByRole("tab", { name: /Chấm kịch bản/ }));
  expect(screen.getByLabelText("Kịch bản cần chấm")).toBeInTheDocument();
});

it("quét ngách: giá ghi trên nút, bảng kênh nhỏ và tỉ lệ view/sub", async () => {
  const f = routeFetch({
    "GET /api/research/options": options(),
    "GET /api/research/niche": {
      ...meta,
      keyword: "mẹo bếp",
      channels: [{ ...channel("Kênh Nhỏ", 2000).channel, hits: 2, best_ratio: 250, best_views: 500000, median_ratio: 125 }],
      videos: [{ ...vid("vid00000001", 500000), channel_id: "UC1", channel_url: "", subscribers: 2000, ratio: 250 }],
    },
  });
  render(<ResearchView />);
  await userEvent.click(await screen.findByRole("tab", { name: /Quét ngách/ }));
  expect(screen.getByRole("button", { name: /Quét ngách · 102 đơn vị/ })).toBeInTheDocument();
  await userEvent.type(screen.getByLabelText("Từ khoá / ngách"), "mẹo bếp");
  await userEvent.selectOptions(screen.getByLabelText("Cỡ kênh"), "0");
  await userEvent.click(screen.getByRole("button", { name: /Quét ngách · 102/ }));
  expect(await screen.findByRole("cell", { name: "×250" })).toBeInTheDocument();
  expect(within(screen.getByRole("list", { name: "Video vượt số người đăng ký" })).getByText(/2 N sub/)).toBeInTheDocument();
  const url = String(f.mock.calls.find(([u]) => String(u).includes("/api/research/niche"))?.[0]);
  expect(url).toContain("max_subs=10000");
  expect(screen.getByText(/Tốn 102 đơn vị/)).toBeInTheDocument();
});

it("so sánh kênh: cần ít nhất 2 kênh, bảng đánh dấu kênh tốt nhất", async () => {
  routeFetch({
    "GET /api/research/options": options(),
    "GET /api/research/compare": { ...meta, units_used: 6, channels: [channel("Kênh A", 2000), { ...channel("Kênh B", 90000), median_views: 9000 }] },
  });
  render(<ResearchView />);
  await userEvent.click(await screen.findByRole("tab", { name: /So sánh kênh/ }));
  const btn = screen.getByRole("button", { name: /So sánh/ });
  expect(btn).toBeDisabled();
  await userEvent.type(screen.getByLabelText("Kênh 1"), "@a");
  await userEvent.type(screen.getByLabelText("Kênh 2"), "@b");
  await userEvent.click(screen.getByRole("button", { name: /So sánh · 6 đơn vị/ }));
  const table = await screen.findByRole("table", { name: "So sánh kênh" });
  expect(within(table).getByText("9 N")).toHaveClass("text-primary");
  expect(within(table).getAllByText("19h · T4")).toHaveLength(2);
});

it("phân tích kênh: giờ đăng theo giờ VN và khán giả ghi rõ là ước tính", async () => {
  routeFetch({ "GET /api/research/options": options(), "GET /api/research/channel": { ...meta, units_used: 3, ...channel("Kênh A", 2000) } });
  render(<ResearchView />);
  await userEvent.click(await screen.findByRole("tab", { name: /Phân tích kênh/ }));
  await userEvent.type(screen.getByLabelText(/Link kênh/), "@kenha");
  await userEvent.click(screen.getByRole("button", { name: /Phân tích kênh · 3/ }));
  expect(await screen.findByText(/Hay đăng lúc/)).toHaveTextContent("19h");
  expect(screen.getByText(/ước tính từ tín hiệu công khai/)).toBeInTheDocument();
  expect(screen.getByText(/YouTube Analytics API/)).toBeInTheDocument();
});

it("bình luận: AI gợi ý ý tưởng, một bấm đưa vào Lái tự động", async () => {
  const f = routeFetch({
    "GET /api/research/options": options(),
    "GET /api/research/video": {
      ...meta, units_used: 2, video: vid("vid00000001", 5000), tags: ["meo"], description: "", comments: [{ text: "Làm món chay đi", likes: 9, replies: 0 }],
      comment_insight: { liked: ["nhanh"], questions: [], complaints: [], ideas: ["Món chay 5 phút"], tone: "" }, thumbnail: null, ai_note: "",
    }, // prettier-ignore
    "POST /api/research/ideas": { added: ["Món chay 5 phút"], skipped: 0 },
  });
  render(<ResearchView />);
  await userEvent.click(await screen.findByRole("tab", { name: /Bình luận, tag, ảnh/ }));
  await userEvent.type(screen.getByLabelText("Link video YouTube"), "https://youtube.com/shorts/vid00000001");
  await userEvent.click(screen.getByRole("button", { name: /Phân tích video · 2/ }));
  expect(await screen.findByText("Món chay 5 phút")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: /Đưa ý tưởng vào Lái tự động/ }));
  await waitFor(() => expect(screen.getByRole("button", { name: /Đã thêm/ })).toBeDisabled());
  const call = f.mock.calls.find(([u]) => String(u).includes("/api/research/ideas"));
  expect(JSON.parse(String((call?.[1] as RequestInit).body)).topics).toEqual(["Món chay 5 phút"]);
});

it("ScriptScore: chấm điểm và dùng câu mở đề xuất", async () => {
  routeFetch({ "POST /api/research/score": score });
  const use = vi.fn();
  render(<ScriptScore script={"Hôm nay mình nói về chảo nhé.\nRửa bằng nước ấm."} onUseHook={use} />);
  await userEvent.click(screen.getByRole("button", { name: /Chấm điểm kịch bản/ }));
  expect(await screen.findByText("5,2")).toBeInTheDocument();
  expect(screen.getByText("4/10")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Dùng câu này" }));
  expect(use).toHaveBeenCalledWith("Đừng rửa chảo kiểu này nữa!");
});
