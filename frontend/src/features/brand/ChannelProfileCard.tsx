"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";

import { Skeleton } from "@/components/ui/Feedback";
import { UnsavedBadge, useDirty } from "@/features/settings/dirty";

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

type ChannelErrors = Partial<Record<"page_name" | "mascot_name" | "opening" | "closing" | "pillars" | "target_seconds", string>>;

/** Lỗi theo từng ô (hiện ngay dưới ô khi gõ). */
export function channelErrors(c: ChannelProfile): ChannelErrors {
  const e: ChannelErrors = {};
  if (!c.page_name.trim()) e.page_name = "Vui lòng nhập tên Fanpage";
  if (!c.mascot_name.trim()) e.mascot_name = "Vui lòng nhập tên linh vật";
  if (/https?:\/\/|www\./i.test(c.opening)) e.opening = "Không ghi link trong câu mở đầu / câu kết";
  if (/https?:\/\/|www\./i.test(c.closing)) e.closing = "Không ghi link trong câu mở đầu / câu kết";
  else if (c.closing && !c.closing.toLowerCase().includes("bình luận"))
    e.closing = "Câu kết phải mời xem link ở bình luận (link chỉ để ở bình luận đầu tiên)";
  if (c.pillars.length === 0) e.pillars = "Cần ít nhất một chủ đề nội dung";
  else if (c.pillars.length > 8) e.pillars = "Tối đa 8 chủ đề";
  else if (c.pillars.some((p) => p.length > 40)) e.pillars = "Mỗi chủ đề tối đa 40 ký tự";
  if (!(c.target_seconds >= 15 && c.target_seconds <= 45)) e.target_seconds = "Độ dài video từ 15 đến 45 giây";
  return e;
}

export function validateChannel(c: ChannelProfile): string | null {
  const e = channelErrors(c);
  return e.page_name ?? e.mascot_name ?? e.closing ?? e.opening ?? e.pillars ?? e.target_seconds ?? null;
}

const snapshot = (c: ChannelProfile, pillarText: string) => JSON.stringify({ c: { ...c, saved: undefined }, p: pillarText });

/** Hồ sơ kênh: AI lên ý tưởng / viết kịch bản đúng giọng Fanpage. */
export function ChannelProfileCard() {
  const toast = useToast();
  const [c, setC] = useState<ChannelProfile>(DEFAULT_CHANNEL);
  const [pillarText, setPillarText] = useState(DEFAULT_CHANNEL.pillars.join("\n"));
  const [saved, setSaved] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [voices, setVoices] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.channel().then(
      (ch) => {
        setC(ch);
        setPillarText(ch.pillars.join("\n"));
        setSaved(snapshot(ch, ch.pillars.join("\n")));
        setLoaded(true);
      },
      () => setLoaded(true),
    );
    api.voices().then(setVoices, () => undefined);
  }, []);

  const set = (patch: Partial<ChannelProfile>) => setC((x) => ({ ...x, ...patch }));
  const current = useMemo(() => ({ ...c, pillars: parsePillars(pillarText) }), [c, pillarText]);
  const dirty = loaded && saved !== null && snapshot(c, pillarText) !== saved;
  useDirty("channel", dirty);
  const errs = dirty ? channelErrors(current) : {};

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const next = current;
    const err = validateChannel(next);
    if (err) return setError(err);
    setBusy(true);
    setError(null);
    try {
      const saved = await api.saveChannel(next);
      setC(saved);
      setPillarText(saved.pillars.join("\n"));
      setSaved(snapshot(saved, saved.pillars.join("\n")));
      toast({
        kind: "success",
        title: "Đã lưu hồ sơ kênh",
        body: "Ý tưởng và kịch bản mới sẽ theo giọng này.",
      });
    } catch (e2) {
      setError((e2 as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Hồ sơ kênh" subtitle="Vẹt lên ý tưởng và viết kịch bản theo giọng Fanpage của bạn." action={<UnsavedBadge show={dirty} />}>
      {!loaded ? (
        <div className="space-y-3" aria-busy="true" aria-label="Đang tải hồ sơ kênh">
          <Skeleton className="h-12" />
          <Skeleton className="h-12" />
          <Skeleton className="h-24" />
        </div>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4">
          {error && <Notice kind="error">{error}</Notice>}
          <div className="grid gap-4 md:grid-cols-2">
            <TextField
              label="Tên Fanpage"
              value={c.page_name}
              maxLength={60}
              error={errs.page_name}
              onChange={(e) => set({ page_name: e.target.value })}
            />
            <TextField
              label="Tên linh vật (người dẫn)"
              value={c.mascot_name}
              maxLength={40}
              error={errs.mascot_name}
              onChange={(e) => set({ mascot_name: e.target.value })}
            />
            <TextField
              label="Câu mở đầu quen thuộc"
              value={c.opening}
              maxLength={80}
              error={errs.opening}
              onChange={(e) => set({ opening: e.target.value })}
            />
            <TextField
              label="Câu kết quen thuộc"
              value={c.closing}
              maxLength={100}
              error={errs.closing}
              hint="Phải mời xem link ở bình luận, không ghi link."
              onChange={(e) => set({ closing: e.target.value })}
            />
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
            <textarea
              aria-label="Chủ đề nội dung"
              aria-invalid={errs.pillars ? true : undefined}
              className={area}
              rows={5}
              value={pillarText}
              onChange={(e) => setPillarText(e.target.value)}
            />
            {errs.pillars && <span className="block text-xs text-danger">{errs.pillars}</span>}
          </label>
          <div className="grid gap-4 md:grid-cols-2">
            <label className="block space-y-2">
              <span className="text-sm text-muted">Giọng đọc mặc định (preset VieNeu)</span>
              <select
                aria-label="Giọng đọc mặc định"
                className={area}
                value={c.default_voice}
                onChange={(e) => set({ default_voice: e.target.value })}
              >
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
              error={errs.target_seconds}
              onChange={(e) => set({ target_seconds: Number(e.target.value) })}
            />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <SubmitButton busy={busy}>Lưu hồ sơ kênh</SubmitButton>
            {dirty && (
              <button
                type="button"
                className="text-sm text-muted hover:text-text"
                onClick={() => {
                  const back = JSON.parse(saved!) as {
                    c: ChannelProfile;
                    p: string;
                  };
                  setC(back.c);
                  setPillarText(back.p);
                  setError(null);
                }}
              >
                Bỏ thay đổi
              </button>
            )}
          </div>
        </form>
      )}
    </Card>
  );
}
