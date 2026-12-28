/**
 * Hoạt cảnh: nhân vật diễn đúng điều đang nói (nằm phơi nắng, tập tạ, mở hộp…) trong bối cảnh tự vẽ,
 * có đạo cụ, hiệu ứng nhỏ và máy quay chậm. Cảnh sản phẩm giữ ảnh thật làm trung tâm.
 * Vẽ trên khung 1080x1920 rồi cắt khung theo tỉ lệ video; nhân vật nằm trong vùng giữa để phụ đề
 * (phía dưới) và tiêu đề (phía trên) không che hành động.
 */
import { AbsoluteFill, spring, useCurrentFrame, useVideoConfig } from "remotion";

import { Character, type Expression } from "../mascot/Character";
import type { Pose } from "../mascot/pose";
import { SettingDefs } from "../templates/ReviewNhanh/settings";
import { actionSpec } from "./catalog";
import { cameraAt, motionAt } from "./motion";
import { ParticleLayer } from "./particles";
import { PropArt } from "./props";
import { FLOOR, StageArt } from "./stages";

export interface Acting {
  action: string;
  setting?: string | null;
  props?: string[] | null;
  emotion?: string | null;
  camera?: string | null;
  caption_position?: "top" | "bottom" | null;
}

export interface ActingRig {
  color: string;
  accent: string;
  show: boolean;
  species?: string | null;
  accessory?: string | null;
  outfit?: string | null;
  outfitColor?: string | null;
  expression?: string | null;
}

const EXPRESSION: Record<string, Expression> = { happy: "happy", excited: "excited", neutral: "calm", sad: "calm", sleepy: "calm", surprised: "excited" };
/** Đạo cụ cầm trên tay: vẽ ở đầu cánh phải, đi theo chuyển động. */
const HELD = new Set(["dumbbell", "water", "phone", "bag", "umbrella", "broom", "clock", "book"]);

function placeProp(id: string, x0: number, s: number, lift: number): { x: number; y: number; scale?: number; rotate?: number; front: boolean } {
  const feet = FLOOR + 20;
  switch (id) {
    case "sun":
      return { x: 850, y: 260, front: false };
    case "lounger":
      return { x: 540, y: 1250, front: false };
    case "bed":
      return { x: 540, y: 1230, front: false };
    case "cart":
      return { x: x0 - 300, y: feet - 70, scale: 0.9, front: false };
    case "towel":
      return { x: 870, y: 820, front: false };
    case "desk":
      return { x: 540, y: feet - 170, front: true };
    case "laptop":
      return { x: 540, y: feet - 200, scale: 0.9, front: true };
    case "food":
      return { x: x0 + 210, y: feet - 40, front: true };
    case "pot":
      return { x: x0 + 250, y: feet - 50, scale: 0.9, front: true };
    case "gift":
      return { x: x0, y: feet - 60, front: true };
    case "coins":
      return { x: x0 + 230, y: feet - 20, front: true };
    case "dumbbell":
      return { x: x0 + s * 0.33, y: feet - s * 0.82 + lift, scale: 1.1, front: true };
    case "water":
      return { x: x0 + s * 0.36, y: feet - s * 0.58, rotate: -20, front: true };
    case "phone":
      return { x: x0 + s * 0.3, y: feet - s * 0.55, scale: 0.8, front: true };
    case "bag":
      return { x: x0 + s * 0.42, y: feet - s * 0.3, scale: 0.9, front: true };
    case "umbrella":
      return { x: x0 + s * 0.18, y: feet - s * 1.12, scale: 1.1, rotate: -8, front: true };
    case "broom":
      return { x: x0 + s * 0.42, y: feet - s * 0.1, rotate: Math.sin(lift) * 10, front: true };
    case "clock":
      return { x: x0 + s * 0.46, y: feet - s * 0.82, scale: 0.7, front: true };
    case "book":
      return { x: x0, y: feet - s * 0.4, scale: 0.95, front: true };
    default:
      return { x: x0 + 220, y: feet - 40, front: true };
  }
}

export const ActingScene: React.FC<{
  acting: Acting;
  rig: ActingRig;
  caption: string;
  duration: number;
  productImage?: string | null;
  words?: { text: string; start: number; end: number }[] | null;
  imageSrc?: (src: string) => string;
}> = ({ acting, rig, caption, duration, productImage, words, imageSrc = (s) => s }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const t = frame / fps;
  const u = Math.min(width, height) / 1080;
  const enter = spring({ frame, fps, config: { damping: 14 } });
  const spec = actionSpec(acting.action);
  const stage = acting.setting || spec.stage;
  const props = acting.props?.length ? acting.props : spec.props;
  const productHero = Boolean(spec.product && productImage);
  const s = productHero ? 470 : 560;
  const x0 = productHero ? 320 : 540;
  const m = motionAt(spec.motion, t, duration);
  const cam = cameraAt(acting.camera || "zoom_in", t, duration);
  const lift = spec.motion === "lift" ? -Math.abs(Math.sin(t * 3.2)) * 150 : t * 2.5;
  const lying = spec.motion === "lie";
  const lieY = props.includes("bed") ? 1010 : 1060;
  const head = lying ? { x: 540 - s * 0.45, y: lieY - 40 } : { x: x0 + m.dx, y: FLOOR + 20 - s * 1.05 + m.dy };
  // Khung nhìn theo tỉ lệ video: dọc thấy cả khung; ngang / vuông giữ vùng quanh nhân vật.
  const vbH = Math.min(1920, (1080 * height) / width);
  const vbY = Math.max(0, Math.min(1920 - vbH, FLOOR + 160 - vbH));
  const expression = EXPRESSION[acting.emotion || spec.emotion] ?? (rig.expression as Expression) ?? "happy";
  const charSpec = { color: rig.color, accent: rig.accent, species: rig.species ?? "parrot", accessory: rig.accessory ?? "none", outfit: rig.outfit ?? "none", outfitColor: rig.outfitColor ?? null, expression } as Parameters<typeof Character>[0]["spec"];
  const mascot = (
    <foreignObject x={-s / 2} y={lying ? -s * 0.6 : -s * 1.2} width={s} height={s * 1.25} style={{ overflow: "visible" }}>
      <div style={{ width: s }}>
        <Character spec={charSpec} t={t} pose={spec.pose as Pose} size={s} words={words ?? undefined} />
      </div>
    </foreignObject>
  );
  const placed = props.map((id) => ({ id, ...placeProp(id, x0 + m.dx, s, lift) }));
  const capTop = acting.caption_position === "bottom" ? height * 0.66 : height * 0.065;

  return (
    <AbsoluteFill data-testid={`acting-${spec.id}`}>
      <svg width={width} height={height} viewBox={`0 ${vbY} 1080 ${vbH}`} preserveAspectRatio="xMidYMid slice">
        <SettingDefs accent={rig.accent} />
        <g transform={`translate(${540 + cam.x} ${960}) scale(${cam.scale}) translate(-540 -960)`}>
          <StageArt stage={stage} color={rig.color} accent={rig.accent} t={t} />
          {placed.filter((p) => !p.front).map((p) => (
            <PropArt key={p.id} id={p.id} x={p.x} y={p.y} scale={p.scale} rotate={p.rotate} t={t} accent={rig.accent} />
          ))}
          {productHero && productImage ? (
            <g transform={`translate(800 ${720 + Math.sin(t * 1.5) * 8}) scale(${0.7 + enter * 0.3})`}>
              <clipPath id="hero-clip">
                <rect x={-210} y={-210} width={420} height={420} rx={34} />
              </clipPath>
              <rect x={-222} y={-222} width={444} height={444} rx={40} fill="#FFFFFF" />
              <image href={imageSrc(productImage)} x={-210} y={-210} width={420} height={420} preserveAspectRatio="xMidYMid slice" clipPath="url(#hero-clip)" />
            </g>
          ) : null}
          {rig.show ? (
            <g data-testid="acting-mascot" transform={lying ? `translate(540 ${lieY}) rotate(${m.rot}) scale(${m.scale})` : `translate(${x0 + m.dx} ${FLOOR + 20 + m.dy}) rotate(${m.rot}) scale(${(0.75 + enter * 0.25) * m.scale})`}>
              {mascot}
              {props.includes("sunglasses") ? <PropArt id="sunglasses" x={0} y={lying ? -s * 0.27 : -s * 0.87} scale={s / 385} t={t} accent={rig.accent} /> : null}
              {spec.id === "sleep" ? (
                <g data-testid="eyes-closed">
                  {[-1, 1].map((k) => (
                    <g key={k} transform={`translate(${k * s * 0.11} ${lying ? -s * 0.27 : -s * 0.87})`}>
                      <circle r={s * 0.082} fill={rig.color} />
                      <path d={`M ${-s * 0.06} 0 Q 0 ${s * 0.05} ${s * 0.06} 0`} stroke="#1F2937" strokeWidth={s * 0.016} fill="none" strokeLinecap="round" />
                    </g>
                  ))}
                </g>
              ) : null}
            </g>
          ) : null}
          {placed.filter((p) => p.front && p.id !== "sunglasses" && (!HELD.has(p.id) || !lying)).map((p) => (
            <PropArt key={p.id} id={p.id} x={p.x} y={p.y} scale={p.scale} rotate={p.rotate} t={t} accent={rig.accent} />
          ))}
          <ParticleLayer kind={spec.particles} t={t} head={head} accent={rig.accent} />
        </g>
      </svg>
      {/* làm tối nhẹ trên / dưới để tiêu đề và phụ đề trắng luôn đọc được */}
      <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(10,12,20,0.45), rgba(10,12,20,0) 22%, rgba(10,12,20,0) 66%, rgba(10,12,20,0.6))" }} />
      {caption ? (
        <div
          data-testid="caption"
          style={{
            position: "absolute",
            top: capTop,
            width,
            padding: `0 ${70 * u}px`,
            textAlign: "center",
            color: rig.color,
            fontSize: 84 * u,
            fontWeight: 900,
            lineHeight: 1.12,
            opacity: enter,
            transform: `translateY(${(1 - enter) * 40}px)`,
            textShadow: "0 6px 24px rgba(0,0,0,0.6), 0 3px 0 #000",
          }}
        >
          {caption}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};
