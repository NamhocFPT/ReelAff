"use client";

import { useEffect, useState, type FormEvent } from "react";

import { Card } from "@/components/ui/Card";
import { Notice } from "@/components/ui/Feedback";
import { SubmitButton, TextField } from "@/components/ui/Form";
import { useToast } from "@/components/ui/Toast";
import { api } from "@/lib/api";
import type { ChannelProfile } from "@/lib/types";

export const DEFAULT_CHANNEL: ChannelProfile = {
  page_name: "Vẹt Biết Hết",
  mascot_name: "Vẹt",
  tone: "Hóm hỉnh, nói thẳng, câu ngắn; ra vẻ “biết hết” nhưng luôn trung thực",
  audience: "Người trẻ 18–35 mua sắm online, thích đồ tiện, giá hợp lý",
  opening: "Vẹt biết hết nè!",
  closing: "Link Vẹt để ở bình luận đầu tiên nha!",
  avoid_words: "rẻ nhất, tốt nhất, cam kết, 100%, chữa khỏi",
  pillars: ["Vẹt soi giá", "Vẹt so sánh", "Vẹt mách mẹo", "Top 3 Vẹt chọn", "Đừng mua nếu…"],
  default_voice: "",
  target_seconds: 18,
  friend_name: "Mây",
  friend_color: "#7CC6FE",
};

const area = "w-full rounded-2xl border border-transparent bg-surface-2 px-4 py-3 text-sm outline-none focus:border-primary/60";

export const parsePillars = (text: string) =>
  text
    .split("\n")
    .map((p) => p.trim())
    .filter((p, i, all) => p && all.findIndex((x) => x.toLowerCase() === p.toLowerCase()) === i);

export function validateChannel(c: ChannelProfile): string | null {
  if (!c.page_name.trim()) return "Vui lòng nhập tên Fanpage";
  if (!c.mascot_name.trim()) return "Vui lòng nhập tên linh vật";
  if (c.closing && !c.closing.toLowerCase().includes("bình luận"))
    return "Câu kết phải mời xem link ở bình luận (link chỉ để ở bình luận đầu tiên)";
  if (/https?:\/\/|www\./i.test(c.closing + c.opening)) return "Không ghi link trong câu mở đầu / câu kết";
  if (c.pillars.length === 0) return "Cần ít nhất một chủ đề nội dung";
  if (c.pillars.length > 8) return "Tối đa 8 chủ đề";
  if (c.pillars.some((p) => p.length > 40)) return "Mỗi chủ đề tối đa 40 ký tự";
  if (c.target_seconds < 15 || c.target_seconds > 45) return "Độ dài video từ 15 đến 45 giây";
  return null;
}

/** Hồ sơ kênh: AI lên ý tưởng / viết kịch bản đúng giọng Fanpage. */
export function ChannelProfileCard() {
  const toast = useToast();
  const [c, setC] = useState<ChannelProfile>(DEFAULT_CHANNEL);
  const [pillarText, setPillarText] = useState(DEFAULT_CHANNEL.pillars.join("\n"));
  const [voices, setVoices] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.channel().then(
      (ch) => {
        setC(ch);
        setPillarText(ch.pillars.join("\n"));
      },
      () => undefined,
    );
    api.voices().then(setVoices, () => undefined);
  }, []);

  const set = (patch: Partial<ChannelProfile>) => setC((x) => ({ ...x, ...patch }));

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const next = { ...c, pillars: parsePillars(pillarText) };
    const err = validateChannel(next);
    if (err) return setError(err);
    setBusy(true);
    setError(null);
    try {
      const saved = await api.saveChannel(next);
      setC(saved);
      setPillarText(saved.pillars.join("\n"));
      toast({ kind: "success", title: "Đã lưu hồ sơ kênh", body: "Ý tưởng và kịch bản mới sẽ theo giọng này." });
    } catch (e2) {
      setError((e2 as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Hồ sơ kênh" subtitle="Vẹt lên ý tưởng và viết kịch bản theo giọng Fanpage của bạn.">
      <form onSubmit={onSubmit} className="space-y-4">
        {error && <Notice kind="error">{error}</Notice>}
        <div className="grid gap-4 md:grid-cols-2">
          <TextField label="Tên Fanpage" value={c.page_name} maxLength={60} onChange={(e) => set({ page_name: e.target.value })} />
          <TextField label="Tên linh vật (người dẫn)" value={c.mascot_name} maxLength={40} onChange={(e) => set({ mascot_name: e.target.value })} />
          <TextField label="Câu mở đầu quen thuộc" value={c.opening} maxLength={80} onChange={(e) => set({ opening: e.target.value })} />
          <TextField label="Câu kết quen thuộc" value={c.closing} maxLength={100} onChange={(e) => set({ closing: e.target.value })} />
        </div>
        <label className="block space-y-2">
          <span className="text-sm text-muted">Giọng văn</span>
          <textarea className={area} rows={2} maxLength={300} value={c.tone} onChange={(e) => set({ tone: e.target.value })} />
        </label>
        <div className="grid gap-4 md:grid-cols-2">
          <TextField label="Khán giả" value={c.audience} maxLength={200} onChange={(e) => set({ audience: e.target.value })} />
          <TextField
            label="Từ không dùng (cách nhau dấu phẩy)"
            value={c.avoid_words}
            maxLength={300}
            onChange={(e) => set({ avoid_words: e.target.value })}
          />
        </div>
        <label className="block space-y-2">
          <span className="text-sm text-muted">Chủ đề nội dung (mỗi dòng một chủ đề, tối đa 8)</span>
          <textarea aria-label="Chủ đề nội dung" className={area} rows={5} value={pillarText} onChange={(e) => setPillarText(e.target.value)} />
        </label>
        <div className="grid gap-4 md:grid-cols-2">
          <label className="block space-y-2">
            <span className="text-sm text-muted">Giọng đọc mặc định (preset VieNeu)</span>
            <select aria-label="Giọng đọc mặc định" className={area} value={c.default_voice} onChange={(e) => set({ default_voice: e.target.value })}>
              <option value="">Mặc định hệ thống</option>
              {voices.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <TextField
            label="Độ dài video mục tiêu (giây)"
            type="number"
            min={15}
            max={45}
            value={c.target_seconds}
            onChange={(e) => set({ target_seconds: Number(e.target.value) })}
          />
        </div>
        <SubmitButton busy={busy}>Lưu hồ sơ kênh</SubmitButton>
      </form>
    </Card>
  );
}
