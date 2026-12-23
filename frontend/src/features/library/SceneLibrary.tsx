"use client";

import { Player } from "@remotion/player";
import { useEffect, useMemo, useState } from "react";

import { ReviewNhanh } from "@video/templates/ReviewNhanh/ReviewNhanh";
import { durationInFrames, FPS, HEIGHT, WIDTH } from "@video/templates/ReviewNhanh/schema";

import { Card } from "@/components/ui/Card";
import { DEFAULT_BRAND } from "@/features/brand/BrandKitCard";
import { BULLET_SLOTS, DEFAULT_POSE, POSE_LABEL, TEMPLATES } from "@/features/storyboard/labels";
import { templateThumb } from "@/features/storyboard/TemplatePicker";
import { api } from "@/lib/api";
import type { BrandKit, MascotPose, SceneTemplate } from "@/lib/types";

import { SAMPLE_IMAGE, SAMPLES, sampleScene } from "./samples";

const input = "w-full rounded-xl bg-surface-2 px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-primary/60";

/** Thư viện cảnh: xem trước trực tiếp từng mẫu Remotion với linh vật của tài khoản. */
export function SceneLibrary() {
  const [template, setTemplate] = useState<SceneTemplate>("hook");
  const [brand, setBrand] = useState<BrandKit>(DEFAULT_BRAND);
  const [caption, setCaption] = useState(SAMPLES.hook.caption);
  const [bullets, setBullets] = useState<string[]>([]);
  const [pose, setPose] = useState<MascotPose | null>(null);

  useEffect(() => {
    api.brand().then(setBrand, () => undefined);
  }, []);

  function choose(t: SceneTemplate) {
    setTemplate(t);
    setCaption(SAMPLES[t].caption);
    setBullets(SAMPLES[t].bullets ?? []);
    setPose(null);
  }

  const props = useMemo(() => {
    const scene = sampleScene(template, { caption, bullets: bullets.length ? bullets : undefined, pose });
    return {
      productName: "Bình giữ nhiệt 500ml",
      productImage: SAMPLE_IMAGE,
      price: 159000,
      mascot: { name: brand.mascot_name, color: brand.color, accent: brand.accent, show: brand.show_mascot },
      scenes: [scene],
    };
  }, [template, caption, bullets, pose, brand]);

  const slots = BULLET_SLOTS[template];
  const info = TEMPLATES.find((t) => t.id === template)!;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <Card title="Các mẫu cảnh" subtitle="Bấm một mẫu để xem trước. Khi chia cảnh, hệ thống tự chọn mẫu; bạn đổi được ở trang Phân cảnh.">
        <ul className="stagger grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4" aria-label="Các mẫu cảnh">
          {TEMPLATES.map((t, i) => (
            <li key={t.id} style={{ "--i": i } as React.CSSProperties}>
              <button
                type="button"
                aria-pressed={t.id === template}
                onClick={() => choose(t.id)}
                className={`lift w-full rounded-2xl bg-surface-2 p-2 text-left ${t.id === template ? "ring-2 ring-primary" : ""}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={templateThumb(t.id)} alt="" className="aspect-[9/16] w-full rounded-xl object-cover" />
                <p className="mt-2 text-sm font-semibold">{t.label}</p>
                <p className="text-xs text-muted">{t.hint}</p>
              </button>
            </li>
          ))}
        </ul>
      </Card>

      <div className="space-y-4 lg:sticky lg:top-4 lg:self-start">
        <Card title={info.label} subtitle={info.hint}>
          <div className="mx-auto max-w-[280px] overflow-hidden rounded-2xl" data-testid="template-player">
            <Player
              component={ReviewNhanh}
              inputProps={props}
              durationInFrames={durationInFrames(props)}
              fps={FPS}
              compositionWidth={WIDTH}
              compositionHeight={HEIGHT}
              style={{ width: "100%", aspectRatio: "9 / 16" }}
              autoPlay
              loop
              controls
              acknowledgeRemotionLicense
            />
          </div>
          <div className="mt-4 space-y-3">
            <label className="block space-y-1">
              <span className="text-xs text-muted">Chữ mẫu</span>
              <input aria-label="Chữ mẫu" className={input} value={caption} maxLength={80} onChange={(e) => setCaption(e.target.value)} />
            </label>
            {slots &&
              slots.labels.map((l, i) => (
                <label key={`${template}-${i}`} className="block space-y-1">
                  <span className="text-xs text-muted">{l}</span>
                  <input
                    aria-label={l}
                    className={input}
                    maxLength={80}
                    value={bullets[i] ?? ""}
                    onChange={(e) => setBullets((b) => Array.from({ length: slots.count }, (_, k) => (k === i ? e.target.value : (b[k] ?? ""))))}
                  />
                </label>
              ))}
            <label className="block space-y-1">
              <span className="text-xs text-muted">Tư thế linh vật</span>
              <select aria-label="Tư thế linh vật" className={input} value={pose ?? ""} onChange={(e) => setPose((e.target.value || null) as MascotPose | null)}>
                <option value="">Theo mẫu ({POSE_LABEL[DEFAULT_POSE[template]].toLowerCase()})</option>
                {(Object.keys(POSE_LABEL) as MascotPose[]).map((p) => (
                  <option key={p} value={p}>
                    {POSE_LABEL[p]}
                  </option>
                ))}
              </select>
            </label>
            <p className="text-xs text-muted">
              Linh vật: <b>{brand.mascot_name}</b>. Đổi tên và màu ở Cài đặt → Bộ nhận diện.
            </p>
          </div>
        </Card>
      </div>
    </div>
  );
}
