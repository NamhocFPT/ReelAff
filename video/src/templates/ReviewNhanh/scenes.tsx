import {
  AbsoluteFill,
  Img,
  interpolate,
  Html5Video,
  Loop,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";

import { Parrot } from "../../mascot/Parrot";
import type { Pose } from "../../mascot/pose";
import { formatPrice, type SceneTemplate, type TimedScene, type TimedWord } from "./schema";

export const resolveSrc = (src: string) => (/^(https?:|data:)/.test(src) ? src : staticFile(src));

/** Tư thế mặc định của vẹt cho từng mẫu cảnh. */
export const DEFAULT_POSE: Record<SceneTemplate, Pose> = {
  classic: "idle",
  hook: "surprised",
  van_de: "thinking",
  san_pham: "point_left",
  so_sanh: "point_right",
  diem_noi_bat: "wing_up",
  cta: "point_down",
};

export interface Brand {
  color: string;
  accent: string;
  show: boolean;
}

export interface LayoutProps {
  scene: TimedScene;
  productName: string;
  productImage: string;
  price?: number | null;
  brand: Brand;
  ctaText: string;
  /** Từ đang đọc trong cảnh (mốc tương đối) để vẹt mấp máy mỏ. */
  words?: TimedWord[] | null;
}

function useScene() {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const t = frame / fps;
  const u = Math.min(width, height) / 1080;
  const portrait = height > width;
  const enter = spring({ frame, fps, config: { damping: 14 } });
  return { frame, fps, width, height, t, u, portrait, enter };
}

/** Cảnh nền kho (video/ảnh) làm mờ + tối, hoặc nền gradient theo màu thương hiệu. */
export const Background: React.FC<{ scene: TimedScene; accent: string }> = ({ scene, accent }) => {
  const { fps } = useVideoConfig();
  const bg = scene.background;
  const veil = <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(10,12,20,0.55), rgba(10,12,20,0.82))" }} />;
  if (bg?.kind === "video") {
    const clipFrames = Math.max(1, Math.round((bg.duration ?? scene.duration) * fps));
    return (
      <AbsoluteFill>
        <Loop durationInFrames={clipFrames}>
          {/* Html5Video (không dùng OffthreadVideo): không cần máy chủ proxy localhost của Remotion,
              vốn lỗi ECONNREFUSED trên Windows có IPv6; chạy được với data URL. */}
          <Html5Video src={resolveSrc(bg.src)} muted style={{ width: "100%", height: "100%", objectFit: "cover", filter: "blur(12px) saturate(1.1)", transform: "scale(1.12)" }} />
        </Loop>
        {veil}
      </AbsoluteFill>
    );
  }
  if (bg?.kind === "image") {
    return (
      <AbsoluteFill>
        <Img src={resolveSrc(bg.src)} style={{ width: "100%", height: "100%", objectFit: "cover", filter: "blur(12px)", transform: "scale(1.12)" }} />
        {veil}
      </AbsoluteFill>
    );
  }
  return <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 30%, ${accent}22, #111827 65%)` }} />;
};

const Title: React.FC<{ text: string; size: number; top: number; color?: string }> = ({ text, size, top, color = "#fff" }) => {
  const { u, enter, width } = useScene();
  return (
    <div
      data-testid="caption"
      style={{
        position: "absolute",
        top,
        width,
        padding: `0 ${70 * u}px`,
        textAlign: "center",
        color,
        fontSize: size * u,
        fontWeight: 900,
        lineHeight: 1.12,
        opacity: enter,
        transform: `translateY(${(1 - enter) * 40}px)`,
        textShadow: "0 6px 24px rgba(0,0,0,0.5)",
      }}
    >
      {text}
    </div>
  );
};

const ProductCard: React.FC<{ src: string; box: number; zoom?: boolean; scene: TimedScene }> = ({ src, box, zoom = true, scene }) => {
  const { frame, fps, enter } = useScene();
  const z = zoom ? interpolate(frame, [0, scene.duration * fps], [1, 1.1], { extrapolateRight: "clamp" }) : 1;
  const drift = zoom ? interpolate(frame, [0, scene.duration * fps], [-12, 12]) : 0;
  return (
    <div style={{ width: box, height: box, borderRadius: box * 0.07, overflow: "hidden", background: "#fff", boxShadow: "0 40px 90px rgba(0,0,0,0.5)", transform: `scale(${enter})` }}>
      <Img src={resolveSrc(src)} style={{ width: "100%", height: "100%", objectFit: "cover", transform: `scale(${z}) translateX(${drift}px)` }} />
    </div>
  );
};

const Mascot: React.FC<{ brand: Brand; pose: Pose; size: number; style: React.CSSProperties; words?: TimedWord[] | null; flip?: boolean }> = ({ brand, pose, size, style, words, flip }) => {
  const { t, enter } = useScene();
  if (!brand.show) return null;
  return (
    <div data-testid="mascot" style={{ position: "absolute", ...style, transform: `scale(${0.6 + enter * 0.4})`, transformOrigin: "bottom center" }}>
      <Parrot t={t} pose={pose} size={size} color={brand.color} accent={brand.accent} words={words} flip={flip} />
    </div>
  );
};

const pose = (scene: TimedScene, template: SceneTemplate): Pose => (scene.pose as Pose | null | undefined) ?? DEFAULT_POSE[template];

/** Mở đầu: câu hỏi chữ thật to + vẹt ngạc nhiên. */
const Hook: React.FC<LayoutProps> = ({ scene, brand, productName, words }) => {
  const { u, height, portrait } = useScene();
  return (
    <>
      <Title text={scene.caption || productName} size={portrait ? 104 : 86} top={height * (portrait ? 0.16 : 0.1)} color={brand.color} />
      <Mascot brand={brand} pose={pose(scene, "hook")} size={(portrait ? 520 : 380) * u} style={{ bottom: height * (portrait ? 0.27 : 0.18), left: "50%", marginLeft: -((portrait ? 520 : 380) * u) / 2 }} words={words} />
    </>
  );
};

/** Vấn đề: biểu tượng cảm xúc lớn + vẹt suy nghĩ. */
const VanDe: React.FC<LayoutProps> = ({ scene, brand, words }) => {
  const { u, height, width, portrait, enter, t } = useScene();
  const shake = Math.sin(t * 14) * 4 * (1 - Math.min(1, t));
  return (
    <>
      <Title text={scene.caption ?? ""} size={84} top={height * 0.08} />
      <div style={{ position: "absolute", top: height * (portrait ? 0.26 : 0.28), left: width / 2 - 230 * u, width: 460 * u, height: 460 * u, borderRadius: "50%", background: "rgba(255,92,92,0.16)", display: "grid", placeItems: "center", transform: `scale(${enter}) translateX(${shake}px)` }}>
        <span style={{ fontSize: 260 * u, lineHeight: 1 }}>{scene.icon || "😩"}</span>
      </div>
      <Mascot brand={brand} pose={pose(scene, "van_de")} size={300 * u} style={{ bottom: height * 0.27, left: 40 * u }} words={words} />
    </>
  );
};

/** Sản phẩm: ảnh lớn có zoom/parallax + tên + giá (nếu có). Không logo sàn. */
const SanPham: React.FC<LayoutProps> = ({ scene, brand, productImage, productName, price, words }) => {
  const { u, height, width, portrait, enter } = useScene();
  const box = Math.min(width, height) * (portrait ? 0.72 : 0.56);
  const src = scene.image || productImage;
  return (
    <>
      <Title text={scene.caption || productName} size={76} top={height * 0.06} />
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", top: -height * (portrait ? 0.06 : 0.02) }}>
        <ProductCard src={src} box={box} scene={scene} />
      </AbsoluteFill>
      {price ? (
        <div style={{ position: "absolute", top: height * (portrait ? 0.62 : 0.72), left: width * 0.1, padding: `${16 * u}px ${30 * u}px`, borderRadius: 999, background: brand.color, color: "#111", fontWeight: 900, fontSize: 60 * u, transform: `rotate(-6deg) scale(${enter})`, boxShadow: "0 12px 30px rgba(0,0,0,0.35)" }}>
          {formatPrice(price)}
        </div>
      ) : null}
      <Mascot brand={brand} pose={pose(scene, "san_pham")} size={260 * u} style={{ bottom: height * 0.25, right: 20 * u }} words={words} flip />
    </>
  );
};

/** So sánh: 2 cột Trước / Sau (gạch đầu dòng 1 và 2). */
const SoSanh: React.FC<LayoutProps> = ({ scene, brand, words }) => {
  const { u, height, width, frame, fps } = useScene();
  const [left = "Trước", right = "Sau"] = scene.bullets ?? [];
  const col = (label: string, text: string, good: boolean, i: number) => {
    const s = spring({ frame: frame - i * 8, fps, config: { damping: 14 } });
    return (
      <div style={{ flex: 1, borderRadius: 32 * u, padding: 34 * u, background: good ? `${brand.accent}33` : "rgba(255,92,92,0.16)", border: `4px solid ${good ? brand.accent : "#FF5C5C"}`, transform: `translateY(${(1 - s) * 80}px)`, opacity: s }}>
        <div style={{ fontSize: 44 * u, fontWeight: 800, color: good ? brand.accent : "#FF7A7A" }}>{good ? "✅ " : "❌ "}{label}</div>
        <div style={{ marginTop: 18 * u, fontSize: 52 * u, fontWeight: 800, color: "#fff", lineHeight: 1.2 }}>{text}</div>
      </div>
    );
  };
  return (
    <>
      <Title text={scene.caption ?? ""} size={76} top={height * 0.07} />
      <div style={{ position: "absolute", top: height * 0.25, left: width * 0.06, right: width * 0.06, display: "flex", gap: 30 * u }}>
        {col("Trước", left, false, 0)}
        {col("Sau", right, true, 1)}
      </div>
      <Mascot brand={brand} pose={pose(scene, "so_sanh")} size={260 * u} style={{ bottom: height * 0.25, left: 30 * u }} words={words} />
    </>
  );
};

/** Điểm nổi bật: tối đa 3 gạch đầu dòng hiện lần lượt. */
const DiemNoiBat: React.FC<LayoutProps> = ({ scene, brand, productImage, words }) => {
  const { u, height, width, frame, fps } = useScene();
  const bullets = (scene.bullets?.length ? scene.bullets : [scene.caption]).slice(0, 3);
  return (
    <>
      <Title text={scene.caption ?? ""} size={74} top={height * 0.06} />
      <div style={{ position: "absolute", top: height * 0.2, left: width / 2 - 150 * u }}>
        <ProductCard src={scene.image || productImage} box={300 * u} zoom={false} scene={scene} />
      </div>
      <div style={{ position: "absolute", top: height * 0.2 + 340 * u, left: width * 0.08, right: width * 0.08, display: "grid", gap: 22 * u }}>
        {bullets.map((b, i) => {
          const s = spring({ frame: frame - 6 - i * Math.round(fps * 0.5), fps, config: { damping: 15 } });
          return (
            <div key={i} style={{ display: "flex", alignItems: "center", gap: 20 * u, padding: `${20 * u}px ${28 * u}px`, borderRadius: 24 * u, background: "rgba(255,255,255,0.08)", transform: `translateX(${(1 - s) * -120}px)`, opacity: s }}>
              <span style={{ display: "grid", placeItems: "center", width: 56 * u, height: 56 * u, borderRadius: "50%", background: brand.color, color: "#111", fontSize: 34 * u, fontWeight: 900 }}>✓</span>
              <span style={{ color: "#fff", fontSize: 48 * u, fontWeight: 800 }}>{b}</span>
            </div>
          );
        })}
      </div>
      <Mascot brand={brand} pose={pose(scene, "diem_noi_bat")} size={240 * u} style={{ bottom: height * 0.24, right: 20 * u }} words={words} flip />
    </>
  );
};

/** Kêu gọi: vẹt chỉ xuống + "Link ở bình luận đầu tiên". */
const Cta: React.FC<LayoutProps> = ({ scene, brand, productImage, ctaText, words }) => {
  const { u, height, width, t, enter } = useScene();
  const arrow = Math.abs(Math.sin(t * 5)) * 24;
  return (
    <>
      <div style={{ position: "absolute", top: height * 0.07, left: width / 2 - 110 * u, transform: `scale(${enter})` }}>
        <ProductCard src={scene.image || productImage} box={220 * u} zoom={false} scene={scene} />
      </div>
      <Title text={scene.caption || ctaText} size={84} top={height * 0.07 + 260 * u} color={brand.color} />
      <Mascot brand={brand} pose={pose(scene, "cta")} size={440 * u} style={{ bottom: height * 0.26, left: "50%", marginLeft: -220 * u }} words={words} />
      <div style={{ position: "absolute", bottom: height * 0.21 - arrow, width: "100%", textAlign: "center", fontSize: 90 * u }}>👇</div>
    </>
  );
};

/** Kiểu cũ: một hình (ảnh sản phẩm / emoji / vẹt) ở giữa. */
const Classic: React.FC<LayoutProps> = ({ scene, brand, productImage, words }) => {
  const { width, height, enter, t } = useScene();
  const box = Math.min(width, height) * (height > width ? 0.76 : 0.6);
  const bobY = Math.sin(t * 2.4) * 10;
  let inner: React.ReactNode;
  if (scene.asset === "icon" && scene.icon) inner = <div style={{ fontSize: box * 0.6, lineHeight: 1, transform: `scale(${enter}) translateY(${bobY}px)` }}>{scene.icon}</div>;
  else if (scene.asset === "mascot") inner = <Parrot t={t} pose={(scene.pose as Pose) ?? "wave"} size={box * 0.8} color={brand.color} accent={brand.accent} words={words} />;
  else inner = <ProductCard src={scene.image || productImage} box={box} scene={scene} />;
  return <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", top: -height * 0.12 }}>{inner}</AbsoluteFill>;
};

export const LAYOUTS: Record<SceneTemplate, React.FC<LayoutProps>> = {
  classic: Classic,
  hook: Hook,
  van_de: VanDe,
  san_pham: SanPham,
  so_sanh: SoSanh,
  diem_noi_bat: DiemNoiBat,
  cta: Cta,
};

/** Mẫu cảnh có tự hiện tiêu đề không (để ReviewNhanh không vẽ tiêu đề lần nữa). */
export const hasOwnTitle = (template: SceneTemplate) => template !== "classic";
