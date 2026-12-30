"use client";

import { Player } from "@remotion/player";
import { useEffect, useMemo, useState } from "react";

import { ReviewNhanh } from "@video/templates/ReviewNhanh/ReviewNhanh";
import { durationInFrames, FPS, HEIGHT, WIDTH } from "@video/templates/ReviewNhanh/schema";

import { Card } from "@/components/ui/Card";
import { ActingThumb, useActingCatalog } from "@/features/acting/ActingPicker";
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
  const [acting, setActing] = useState<string | null>(null);

  useEffect(() => {
    api.brand().then(setBrand, () => undefined);
  }, []);
  const catalog = useActingCatalog();

  function choose(t: SceneTemplate) {
    setTemplate(t);
    setCaption(SAMPLES[t].caption);
    setBullets(SAMPLES[t].bullets ?? []);
    setPose(null);
    setActing(null);
  }

  const props = useMemo(() => {
    const base = sampleScene(template, { caption, bullets: bullets.length ? bullets : undefined, pose });
    const scene = acting ? { ...base, acting: { action: acting, camera: "zoom_in" as const } } : base;
    return {
      productName: "Bình giữ nhiệt 500ml",
      productImage: SAMPLE_IMAGE,
      price: 159000,
      mascot: { name: brand.mascot_name, color: brand.color, accent: brand.accent, show: brand.show_mascot },
      scenes: [scene],
    };
  }, [template, caption, bullets, pose, brand, acting]);

  const slots = BULLET_SLOTS[template];
  const info = TEMPLATES.find((t) => t.id === template)!;
  const actingInfo = catalog?.actions.find((a) => a.id === acting);

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <Card title="Các mẫu cảnh" subtitle="Bấm một mẫu để xem trước. Khi chia cảnh, hệ thống tự chọn mẫu; bạn đổi được ở trang Phân cảnh.">
        <ul className="stagger grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4" aria-label="Các mẫu cảnh">
          {TEMPLATES.filter((t) => t.id !== "cast").map((t, i) => (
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

      <Card
        className="lg:col-start-1"
        title="Hoạt cảnh"
        subtitle="Nhân vật diễn theo lời nói thay vì chỉ đứng nói. Khi chia cảnh, AI tự chọn; bạn đổi ở trang Phân cảnh hoặc trình chỉnh sửa."
      >
        {!catalog ? (
          <p className="text-sm text-muted">Đang tải danh mục…</p>
        ) : (
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-2" aria-label="Các hoạt cảnh">
            {catalog.actions.map((a) => (
              <li key={a.id}>
                <button
                  type="button"
                  aria-pressed={a.id === acting}
                  onClick={() => {
                    setActing(a.id);
                    setCaption(a.label);
                  }}
                  className={`flex w-full items-center gap-2 rounded-xl border p-2 text-left text-xs hover:border-primary/60 ${a.id === acting ? "border-primary bg-primary/10" : "border-border"}`}
                >
                  <ActingThumb emoji={a.emoji} motion={a.motion} size={34} />
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{a.label}</span>
                    <span className="block truncate text-muted">
                      {catalog.stages.find((s) => s.id === a.stage)?.label}
                      {a.product ? " · sản phẩm" : ""}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="space-y-4 lg:sticky lg:row-span-2 lg:row-start-1 lg:col-start-2 lg:top-4 lg:self-start">
        <Card title={actingInfo ? `Hoạt cảnh: ${actingInfo.label}` : info.label} subtitle={actingInfo ? "Xem trước nhân vật diễn trong bối cảnh tự vẽ" : info.hint}>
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
