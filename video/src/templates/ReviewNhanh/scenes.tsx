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

import { type Accessory, Character, type Expression, type Outfit, type Species } from "../../mascot/Character";
import type { Pose } from "../../mascot/pose";
import { type CastMember, formatPrice, type SceneTemplate, type Setting, type TimedScene, type TimedWord } from "./schema";
import { SettingBackdrop } from "./settings";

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
  talk: "wave",
  dialogue: "idle",
  list_tips: "wing_up",
  fact_card: "point_left",
  qanda: "thinking",
  story: "idle",
  cast: "idle",
};

interface Rig {
  species?: Species | null;
  accessory?: Accessory | null;
  outfit?: Outfit | null;
  outfitColor?: string | null;
  expression?: Expression | null;
  hair?: string | null;
}

export interface Friend extends Rig {
  name: string;
  color: string;
  accent?: string | null;
  show: boolean;
}

export interface Brand extends Rig {
  name?: string | null;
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
  friend?: Friend;
  /** Số thứ tự của mẹo (mẫu Mẹo đánh số), bắt đầu từ 1. */
  tipNo?: number;
  /** Truyện: cả dàn nhân vật. */
  cast?: CastMember[];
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
export const FootageBackground: React.FC<{ src: string; offset: number; duration: number; seed: number }> = ({ src, offset, duration, seed }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = Math.min(1, frame / Math.max(1, duration * fps));
  const dir = seed % 2 === 0 ? 1 : -1;
  return (
    <AbsoluteFill data-testid="footage" style={{ backgroundColor: "#000" }}>
      <Html5Video
        src={resolveSrc(src)}
        trimBefore={Math.round(offset * fps)}
        muted
        style={{ width: "100%", height: "100%", objectFit: "cover", transform: `scale(${1.06 + 0.08 * p}) translateX(${dir * (p - 0.5) * 3}%)` }}
      />
      <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(0,0,0,0.35), rgba(0,0,0,0) 20%, rgba(0,0,0,0) 70%, rgba(0,0,0,0.45))" }} />
    </AbsoluteFill>
  );
};

export const Background: React.FC<{ scene: TimedScene; accent: string; color?: string; setting?: Setting | null }> = ({ scene, accent, color = "#FAD85D", setting }) => {
  const { fps } = useVideoConfig();
  const bg = scene.background;
  const veil = <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(10,12,20,0.55), rgba(10,12,20,0.82))" }} />;
  if (bg?.kind === "video" && bg.footage) {
    // Cảnh quay của bạn: rõ nét, cắt khung theo tỉ lệ video, zoom + lia chậm (Ken Burns)
    return <FootageBackground src={bg.src} offset={bg.offset ?? 0} duration={scene.duration} seed={Math.round(scene.start * 10)} />;
  }
  if (bg?.kind === "video") {
    const clipFrames = Math.max(1, Math.round((bg.duration ?? scene.duration) * fps));
    return (
      <AbsoluteFill>
        <Loop durationInFrames={clipFrames}>
          {/* Html5Video (không dùng OffthreadVideo): không cần máy chủ proxy localhost của Remotion,
              vốn lỗi ECONNREFUSED trên Windows có IPv6; chạy được với data URL. */}
          <Html5Video src={resolveSrc(bg.src)} muted style={{ width: "100%", height: "100%", objectFit: "cover", filter: bg.blurred ? "saturate(1.1)" : "blur(12px) saturate(1.1)", transform: "scale(1.12)" }} />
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
  if (setting) return <SettingBackdrop setting={setting} color={color} accent={accent} />;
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
      <Character spec={brand} t={t} pose={pose} size={size} words={words} flip={flip} />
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

/** So sánh: 2 cột Trước / Sau (gạch đầu dòng 1 và 2) + ảnh thật của sản phẩm (nếu có). */
const SoSanh: React.FC<LayoutProps> = ({ scene, brand, words, productImage }) => {
  const { u, height, width, frame, fps, portrait } = useScene();
  const photo = scene.image || productImage;
  const photoBox = (portrait ? 230 : 170) * u;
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
      {photo ? (
        <div data-testid="product-photo" style={portrait ? { position: "absolute", top: height * 0.17, left: width / 2 - photoBox / 2 } : { position: "absolute", top: 30 * u, right: 30 * u }}>
          <ProductCard src={photo} box={photoBox} zoom={false} scene={scene} />
        </div>
      ) : null}
      <div style={{ position: "absolute", top: height * (photo && portrait ? 0.31 : 0.25), left: width * 0.06, right: width * 0.06, display: "flex", gap: 30 * u }}>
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
  else if (scene.asset === "mascot") inner = <Character spec={brand} t={t} pose={(scene.pose as Pose) ?? "wave"} size={box * 0.8} words={words} />;
  else inner = <ProductCard src={scene.image || productImage} box={box} scene={scene} />;
  return <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", top: -height * 0.12 }}>{inner}</AbsoluteFill>;
};

// ---------- Mẫu cảnh không cần sản phẩm (video nội dung tự do) ----------

/**
 * Chữ chính của cảnh: chữ trên màn hình người dùng tự viết thắng; chữ tự cắt từ lời đọc ("…" cụt)
 * thì hiện nguyên câu nếu đủ ngắn.
 */
export const shortLine = (scene: Pick<TimedScene, "narration" | "caption">, max = 42) => {
  const full = scene.narration.trim();
  const cap = (scene.caption ?? "").trim();
  if (cap && !cap.endsWith("…")) return cap;
  return full && full.length <= max ? full : cap || full;
};

/** Chân nhân vật ở các mẫu nội dung tự do: đủ cao để phụ đề 3 dòng không đè lên. */
const GROUND = 0.3;

const BuddyAt: React.FC<{ friend?: Friend; size: number; style: React.CSSProperties; talking?: boolean; words?: TimedWord[] | null; flip?: boolean }> = ({ friend, size, style, talking, words, flip }) => {
  const { t, enter } = useScene();
  if (!friend?.show) return null;
  return (
    <div style={{ position: "absolute", ...style, transform: `scale(${0.6 + enter * 0.4})`, transformOrigin: "bottom center" }}>
      <Character
        spec={{ species: friend.species ?? "cloud", color: friend.color, accent: friend.accent ?? "#FFFFFF", accessory: friend.accessory, expression: friend.expression, outfit: friend.outfit, outfitColor: friend.outfitColor }}
        t={t}
        pose={talking ? "wave" : "idle"}
        size={size}
        talking={talking}
        words={talking ? words : null}
        flip={flip}
      />
    </div>
  );
};

const Card: React.FC<{ children: React.ReactNode; top: number; color?: string; delay?: number }> = ({ children, top, color = "rgba(17,24,39,0.82)", delay = 0 }) => {
  const { u, width, frame, fps } = useScene();
  const s = spring({ frame: frame - delay, fps, config: { damping: 14 } });
  return (
    <div style={{ position: "absolute", top, left: width * 0.07, right: width * 0.07, padding: `${36 * u}px ${44 * u}px`, borderRadius: 40 * u, background: color, boxShadow: "0 24px 60px rgba(0,0,0,0.35)", transform: `translateY(${(1 - s) * 60}px) scale(${0.9 + s * 0.1})`, opacity: s }}>
      {children}
    </div>
  );
};

/** Vẹt nói với người xem: chữ to + vẹt lớn (bạn diễn đứng nghe nếu có). */
const Talk: React.FC<LayoutProps> = ({ scene, brand, words, friend, productName }) => {
  const { u, height, portrait } = useScene();
  const size = (portrait ? 500 : 360) * u;
  return (
    <>
      <Title text={shortLine(scene) || productName} size={portrait ? 96 : 80} top={height * (portrait ? 0.12 : 0.08)} color={brand.color} />
      <Mascot brand={brand} pose={pose(scene, "talk")} size={size} style={{ bottom: height * GROUND, left: "50%", marginLeft: friend?.show ? -size * 0.85 : -size / 2 }} words={words} />
      <BuddyAt friend={friend} size={size * 0.62} style={{ bottom: height * GROUND, right: 50 * u }} flip />
    </>
  );
};

/** Thoại: 2 nhân vật đứng hai bên, bong bóng lời phía trên người đang nói. */
const Dialogue: React.FC<LayoutProps> = ({ scene, brand, words, friend }) => {
  const { u, height, width, portrait, enter } = useScene();
  const fromFriend = scene.speaker === "friend" && friend?.show;
  const size = (portrait ? 400 : 300) * u;
  // Bong bóng thoại hiện cả câu khi đủ ngắn (cắt ngắn "…" trông cụt), dài thì dùng chữ trên màn hình.
  const full = scene.narration.trim();
  const text = full && full.length <= 90 ? full : scene.caption || full;
  const fontSize = (text.length > 45 ? 48 : 58) * u;
  const name = fromFriend ? friend?.name ?? "Mây" : brand.name || "Vẹt";
  return (
    <>
      <div style={{ position: "absolute", top: height * (portrait ? 0.14 : 0.08), left: fromFriend ? width * 0.2 : width * 0.06, right: fromFriend ? width * 0.06 : width * 0.2, transform: `scale(${enter})`, transformOrigin: fromFriend ? "bottom right" : "bottom left" }}>
        <div style={{ position: "relative", padding: `${30 * u}px ${40 * u}px`, borderRadius: 44 * u, background: "#fff", color: "#111", fontSize, fontWeight: 800, lineHeight: 1.2, boxShadow: "0 20px 50px rgba(0,0,0,0.35)" }}>
          <div style={{ fontSize: 34 * u, fontWeight: 800, color: fromFriend ? friend?.color : brand.accent, marginBottom: 8 * u }}>{name}</div>
          {text}
          <div style={{ position: "absolute", bottom: -34 * u, [fromFriend ? "right" : "left"]: 90 * u, width: 0, height: 0, borderLeft: `${26 * u}px solid transparent`, borderRight: `${26 * u}px solid transparent`, borderTop: `${40 * u}px solid #fff` }} />
        </div>
      </div>
      <Mascot brand={brand} pose={pose(scene, "dialogue")} size={size} style={{ bottom: height * GROUND, left: 40 * u, opacity: fromFriend ? 0.85 : 1 }} words={fromFriend ? null : words} />
      <BuddyAt friend={friend} size={size * 0.8} style={{ bottom: height * GROUND, right: 50 * u }} talking={Boolean(fromFriend)} words={words} flip />
    </>
  );
};

/** Mẹo đánh số: số thật to + nội dung mẹo trong thẻ. */
const ListTips: React.FC<LayoutProps> = ({ scene, brand, words, tipNo = 1 }) => {
  const { u, height, width, enter } = useScene();
  const tip = scene.bullets?.[0] || scene.caption;
  return (
    <>
      <div style={{ position: "absolute", top: height * 0.1, left: width / 2 - 120 * u, width: 240 * u, height: 240 * u, borderRadius: "50%", background: brand.color, color: "#111", display: "grid", placeItems: "center", fontSize: 150 * u, fontWeight: 900, transform: `scale(${enter}) rotate(${(1 - enter) * -30}deg)`, boxShadow: "0 20px 50px rgba(0,0,0,0.35)" }}>
        {tipNo}
      </div>
      <Card top={height * 0.1 + 290 * u} delay={6}>
        <div style={{ fontSize: 40 * u, fontWeight: 800, color: brand.color }}>Mẹo {tipNo}</div>
        <div data-testid="caption" style={{ marginTop: 10 * u, fontSize: 64 * u, fontWeight: 900, color: "#fff", lineHeight: 1.15 }}>{tip}</div>
      </Card>
      <Mascot brand={brand} pose={pose(scene, "list_tips")} size={300 * u} style={{ bottom: height * GROUND, right: 30 * u }} words={words} flip />
    </>
  );
};

/** Thẻ sự thật: một con số / sự thật thật to. */
const FactCard: React.FC<LayoutProps> = ({ scene, brand, words }) => {
  const { u, height, frame, fps } = useScene();
  const big = scene.bullets?.[0] || "?";
  const pop = spring({ frame: frame - 4, fps, config: { damping: 9, mass: 0.7 } });
  return (
    <>
      <Card top={height * 0.1}>
        <div style={{ fontSize: 40 * u, fontWeight: 800, color: brand.accent }}>Bạn có biết?</div>
        <div style={{ fontSize: 200 * u, fontWeight: 900, color: brand.color, lineHeight: 1, margin: `${16 * u}px 0`, transform: `scale(${pop})`, transformOrigin: "left center" }}>{big}</div>
        <div data-testid="caption" style={{ fontSize: 56 * u, fontWeight: 800, color: "#fff", lineHeight: 1.2 }}>{scene.caption}</div>
      </Card>
      <Mascot brand={brand} pose={pose(scene, "fact_card")} size={320 * u} style={{ bottom: height * GROUND, right: 30 * u }} words={words} flip />
    </>
  );
};

/** Hỏi – đáp: thẻ "Hỏi" với câu hỏi, vẹt suy nghĩ, dấu hỏi nảy. */
const QandA: React.FC<LayoutProps> = ({ scene, brand, words, friend }) => {
  const { u, height, width, t } = useScene();
  const bounce = Math.abs(Math.sin(t * 4)) * 26;
  return (
    <>
      <Card top={height * 0.1}>
        <div style={{ display: "inline-block", padding: `${8 * u}px ${24 * u}px`, borderRadius: 999, background: brand.color, color: "#111", fontSize: 38 * u, fontWeight: 900 }}>Hỏi</div>
        <div data-testid="caption" style={{ marginTop: 18 * u, fontSize: 66 * u, fontWeight: 900, color: "#fff", lineHeight: 1.15 }}>{scene.caption || scene.narration}</div>
      </Card>
      <div style={{ position: "absolute", top: height * 0.42 - bounce, left: width * 0.62, fontSize: 200 * u, fontWeight: 900, color: brand.color, textShadow: "0 10px 30px rgba(0,0,0,0.4)" }}>?</div>
      <Mascot brand={brand} pose={pose(scene, "qanda")} size={360 * u} style={{ bottom: height * GROUND, left: 40 * u }} words={words} />
      <BuddyAt friend={friend} size={240 * u} style={{ bottom: height * GROUND, right: 40 * u }} flip />
    </>
  );
};

/** Kể chuyện: dải tiêu đề kiểu truyện + nhân vật đứng trong bối cảnh. */
const Story: React.FC<LayoutProps> = ({ scene, brand, words, friend }) => {
  const { u, height, width, enter, portrait } = useScene();
  const size = (portrait ? 420 : 320) * u;
  return (
    <>
      <div data-testid="caption" style={{ position: "absolute", top: height * 0.1, left: width * 0.08, right: width * 0.08, padding: `${24 * u}px ${36 * u}px`, borderRadius: 24 * u, background: "rgba(255,248,230,0.94)", color: "#3B2A1A", fontSize: 58 * u, fontWeight: 800, lineHeight: 1.2, textAlign: "center", transform: `rotate(${-1.5 * enter}deg) scale(${enter})`, boxShadow: "0 16px 40px rgba(0,0,0,0.3)" }}>
        {scene.caption}
      </div>
      <Mascot brand={brand} pose={pose(scene, "story")} size={size} style={{ bottom: height * GROUND, left: friend?.show ? 60 * u : width / 2 - size / 2 }} words={scene.speaker === "friend" ? null : words} />
      <BuddyAt friend={friend} size={size * 0.7} style={{ bottom: height * GROUND, right: 70 * u }} talking={scene.speaker === "friend"} words={words} flip />
    </>
  );
};

const EMOTION_POSE: Record<string, Pose> = {
  surprised: "surprised",
  happy: "wave",
  excited: "cheer",
  sad: "thinking",
  sleepy: "idle",
  neutral: "idle",
  angry: "hands_hips",
  scared: "two_hands_up",
  embarrassed: "shrug",
  crying: "bow",
  confident: "crossed_arms",
  confused: "shrug",
};

/** Truyện: cả dàn nhân vật đứng trên sân khấu; chỉ người đang nói cử động miệng, có bảng tên. */
const Cast: React.FC<LayoutProps> = ({ scene, words, cast }) => {
  const { u, width, height, portrait, t, enter } = useScene();
  const people = (cast ?? []).filter((m) => m.show !== false).slice(0, 4);
  const n = Math.max(1, people.length);
  const size = Math.min((portrait ? 400 : 300) * u, (width * 0.88) / n);
  const slot = width / n;
  const speaker = scene.speaker ?? "";
  const narrator = (cast ?? []).find((m) => m.key === speaker && m.show === false);
  return (
    <>
      {narrator ? (
        <div data-testid="narrator-tag" style={{ position: "absolute", top: height * (portrait ? 0.12 : 0.08), width: "100%", textAlign: "center" }}>
          <span style={{ padding: `${10 * u}px ${30 * u}px`, borderRadius: 999, background: "rgba(17,24,39,0.78)", color: "#fff", fontSize: 38 * u, fontWeight: 800 }}>🎙 {narrator.name}</span>
        </div>
      ) : null}
      {people.map((m, i) => {
        const talking = m.key === speaker;
        const left = slot * i + slot / 2 - size / 2;
        const flip = slot * i + slot / 2 > width / 2;
        const spec = { species: m.species ?? "parrot", color: m.color ?? "#FAD85D", accent: m.accent ?? "#FFFFFF", accessory: m.accessory, expression: m.expression, emotion: talking ? scene.emotion ?? null : null, outfit: m.outfit, outfitColor: m.outfitColor, hair: m.hair };
        return (
          <div
            key={m.key}
            data-testid="cast-member"
            data-speaking={talking ? "1" : "0"}
            style={{ position: "absolute", bottom: height * GROUND, left, width: size, transform: `scale(${(0.6 + enter * 0.4) * (talking ? 1.08 : 0.94)})`, transformOrigin: "bottom center", opacity: talking || narrator ? 1 : 0.9 }}
          >
            {talking ? (
              <div style={{ position: "absolute", bottom: "100%", left: "50%", transform: "translateX(-50%)", marginBottom: 10 * u, padding: `${6 * u}px ${20 * u}px`, borderRadius: 999, background: m.color ?? "#FAD85D", color: "#111", fontSize: 32 * u, fontWeight: 900, whiteSpace: "nowrap", boxShadow: "0 8px 20px rgba(0,0,0,0.3)" }}>
                {m.name}
              </div>
            ) : null}
            <Character
              spec={spec}
              t={t + i * 0.7}
              pose={talking ? EMOTION_POSE[scene.emotion ?? "neutral"] ?? "idle" : "idle"}
              size={size}
              talking={talking}
              words={talking ? words : null}
              flip={flip}
              action={talking ? scene.acting?.action ?? null : null}
            />
          </div>
        );
      })}
    </>
  );
};

export const LAYOUTS: Record<SceneTemplate, React.FC<LayoutProps>> = {
  classic: Classic,
  hook: Hook,
  van_de: VanDe,
  san_pham: SanPham,
  so_sanh: SoSanh,
  diem_noi_bat: DiemNoiBat,
  cta: Cta,
  talk: Talk,
  dialogue: Dialogue,
  list_tips: ListTips,
  fact_card: FactCard,
  qanda: QandA,
  story: Story,
  cast: Cast,
};

/** Mẫu cảnh có tự hiện tiêu đề không (để ReviewNhanh không vẽ tiêu đề lần nữa). */
export const hasOwnTitle = (template: SceneTemplate) => template !== "classic";


/** Nhãn dán (chữ / emoji) người dùng thêm trong trình chỉnh sửa; bật lên nhẹ khi vào cảnh. */
export const Stickers: React.FC<{ items: { text: string; x?: number; y?: number; size?: number }[] }> = ({ items }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const u = Math.min(width, height) / 1080;
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {items.map((it, i) => {
        const pop = spring({ frame: frame - i * 4, fps, config: { damping: 11 } });
        const size = it.size ?? 1;
        return (
          <div
            key={i}
            data-testid="sticker"
            style={{
              position: "absolute",
              left: `${it.x ?? 50}%`,
              top: `${it.y ?? 30}%`,
              transform: `translate(-50%, -50%) scale(${pop}) rotate(${i % 2 ? 4 : -4}deg)`,
              padding: `${14 * u * size}px ${26 * u * size}px`,
              borderRadius: 28 * u * size,
              background: "rgba(255,255,255,0.94)",
              color: "#111",
              fontWeight: 900,
              fontSize: 54 * u * size,
              whiteSpace: "nowrap",
              boxShadow: "0 12px 30px rgba(0,0,0,0.35)",
            }}
          >
            {it.text}
          </div>
        );
      })}
    </AbsoluteFill>
  );
};
