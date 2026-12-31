/**
 * Hoạt cảnh: nhân vật diễn đúng điều đang nói (nằm phơi nắng, tập tạ, mở hộp…) trong bối cảnh tự vẽ,
 * có đạo cụ, hiệu ứng nhỏ và máy quay chậm. Cảnh sản phẩm giữ ảnh thật làm trung tâm.
 * Vẽ trên khung 1080x1920 rồi cắt khung theo tỉ lệ video; nhân vật nằm trong vùng giữa để phụ đề
 * (phía dưới) và tiêu đề (phía trên) không che hành động.
 */
import { AbsoluteFill, spring, useCurrentFrame, useVideoConfig } from "remotion";

import { Character, type Expression } from "../mascot/Character";
import type { Pose } from "../mascot/pose";
import { type Look, stickHands } from "../mascot/Stickman";
import { stickJoints, stickPose } from "../mascot/stickRig";
import { boardSchedule, figureReveal, wordsShown } from "./board";
import { SettingDefs } from "../templates/ReviewNhanh/settings";
import { actionSpec } from "./catalog";
import { cameraAt, motionAt } from "./motion";
import { marksCeilingSvg } from "./layout";
import { ParticleLayer } from "./particles";
import { PropArt } from "./props";
import { FLOOR, StageArt } from "./stages";

export interface Acting {
  action: string;
  setting?: string | null;
  props?: string[] | null;
  /** Trang phục theo nội dung cảnh (vd. vương miện khi lời nói tới nhà vua) */
  costume?: string | null;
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
  hair?: string | null;
}

const BOARD_INK = "#1B1B1F";

/** Nền kiểu trắng đen / bảng trắng / màu vẽ tay (vẽ bằng code, không ảnh). */
const LightStage: React.FC<{ look: Look; t: number }> = ({ look, t }) => {
  if (look === "paint") return null;
  const wb = look === "whiteboard";
  return (
    <g data-testid={`stage-${look}`}>
      <rect x={0} y={0} width={1080} height={1920} fill={wb ? "#FEFEFC" : "#FFFFFF"} />
      {wb && <rect x={40} y={60} width={1000} height={1800} rx={18} fill="none" stroke="#E5E7EB" strokeWidth={6} />}
      <path d={`M 160 ${FLOOR + 22} Q 540 ${FLOOR + 16 + Math.sin(t) * 0.5} 920 ${FLOOR + 24}`} stroke={BOARD_INK} strokeWidth={5} fill="none" strokeLinecap="round" opacity={0.75} />
    </g>
  );
};

// Loài khác người que chỉ có 4 nét mặt: gộp 12 cảm xúc về gần nhất. Người que vẽ đủ 12 (face.ts).
const EXPRESSION: Record<string, Expression> = {
  happy: "happy",
  excited: "excited",
  neutral: "calm",
  sad: "calm",
  sleepy: "calm",
  surprised: "excited",
  angry: "calm",
  scared: "excited",
  embarrassed: "cheeky",
  crying: "calm",
  confident: "cheeky",
  confused: "calm",
};
/** Đạo cụ cầm trên tay: vẽ ở đầu cánh phải, đi theo chuyển động. */
const HELD = new Set(["dumbbell", "water", "phone", "bag", "umbrella", "broom", "clock", "book", "sickle", "hoe", "stone_tool", "pill", "cash", "wallet", "calculator"]);

function placeProp(id: string, x0: number, s: number, lift: number): { x: number; y: number; scale?: number; rotate?: number; front: boolean } {
  const feet = FLOOR + 20;
  switch (id) {
    case "sun":
      return { x: 850, y: 260, front: false };
    case "throne":
      return { x: 540, y: feet - 10, scale: 1.45, front: false };
    case "scales":
      return { x: x0 - 300, y: feet - 380, scale: 0.8, front: false };
    case "gavel":
      return { x: 790, y: feet - 640, scale: 1.1, front: false };
    case "toilet":
      return { x: x0 + 280, y: feet, scale: 0.9, front: false };
    case "can":
      return { x: x0 + 230, y: feet - 20, scale: 1, front: true };
    case "scroll":
      return { x: x0 + 250, y: feet - s * 0.55, scale: 0.8, front: true };
    case "map":
      return { x: x0 + s * 0.62, y: feet - s * 0.95, scale: 1.1, front: false };
    case "vehicle":
      return { x: 640, y: feet - 40, scale: 1.05, front: false };
    case "gate":
      return { x: 300, y: feet, scale: 1, front: false };
    case "flag":
      return { x: x0 + s * 0.45, y: feet, scale: 1, front: false };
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
    case "sickle":
      return { x: x0 + s * 0.4, y: feet - s * 0.5 + Math.sin(lift) * 20, scale: 0.9, rotate: Math.sin(lift * 2) * 25, front: true };
    case "rice":
      return { x: x0 - 260, y: feet - 20, scale: 1.2, front: false };
    case "hoe":
      return { x: x0 + s * 0.42, y: feet - s * 0.2, scale: 1, rotate: -20 + Math.sin(lift * 3) * 20, front: true };
    case "pole":
      return { x: x0, y: feet - s * 0.95, scale: 0.9, front: true };
    case "anvil":
      return { x: x0 + 280, y: feet - 90, scale: 0.9, front: true };
    case "vase":
      return { x: x0 + 300, y: feet - 90, scale: 1, front: false };
    case "buffalo":
      return { x: 300, y: feet - 30, scale: 0.9, front: false };
    case "stethoscope":
      return { x: x0 + s * 0.5, y: feet - s * 0.75, scale: 0.9, front: true };
    case "pill":
      return { x: x0 + s * 0.38, y: feet - s * 0.62, scale: 0.6, front: true };
    case "thermometer":
      return { x: x0 + 280, y: feet - s * 0.9, scale: 0.8, rotate: 15, front: true };
    case "mat":
      return { x: 540, y: feet + 10, scale: 1, front: false };
    case "flask":
      return { x: x0 + 260, y: feet - 380, scale: 0.9, front: true };
    case "microscope":
      return { x: x0 - 280, y: feet - 420, scale: 0.95, front: false };
    case "cash":
      return { x: x0 + s * 0.4, y: feet - s * 0.6, scale: 0.6, front: true };
    case "wallet":
      return { x: x0 + s * 0.42, y: feet - s * 0.6, scale: 0.7, front: true };
    case "calculator":
      return { x: x0 + s * 0.4, y: feet - s * 0.6, scale: 0.6, front: true };
    case "jars":
      return { x: x0 + 20, y: feet - 40, scale: 0.85, front: true };
    case "chart":
      return { x: x0 + 300, y: feet - s * 0.95, scale: 0.95, front: false };
    case "piggy":
      return { x: x0 + 270, y: feet - 110, scale: 0.85, front: true };
    case "stone_tool":
      return { x: x0 + s * 0.38, y: feet - s * 0.55, scale: 0.9, rotate: Math.sin(lift * 2) * 15, front: true };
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
  look?: Look | null;
  continuous?: boolean;
  pose?: Pose | null;
  customPose?: boolean;
}> = ({ acting, rig, caption, duration, productImage, words, imageSrc = (s) => s, look: lookIn, continuous = false, pose: poseOverride, customPose = false }) => {
  const look: Look = lookIn ?? "color";
  const board = look === "mono" || look === "whiteboard";
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const t = frame / fps;
  const u = Math.min(width, height) / 1080;
  const enter = spring({ frame, fps, config: { damping: 14 } });
  const spec = actionSpec(acting.action);
  const activePose = ((customPose && poseOverride ? poseOverride : (poseOverride ?? spec.pose)) as Pose);
  const activeAction = customPose && poseOverride ? null : spec.id;
  const stage = acting.setting || spec.stage;
  // Danh sách rỗng = cố ý không đạo cụ (lời cảnh không nhắc tới); thiếu hẳn = theo hành động
  const props = Array.isArray(acting.props) ? acting.props : spec.props;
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
  const emotion = acting.emotion || spec.emotion || null;
  const expression = (emotion ? EXPRESSION[emotion] : null) ?? (rig.expression as Expression) ?? "happy";
  const charSpec = { color: rig.color, accent: rig.accent, species: rig.species ?? "parrot", accessory: acting.costume ?? spec.costume ?? rig.accessory ?? "none", outfit: rig.outfit ?? "none", outfitColor: rig.outfitColor ?? null, expression: rig.species === "stickman" ? ((rig.expression as Expression) ?? "happy") : expression, emotion, hair: rig.hair ?? null } as Parameters<typeof Character>[0]["spec"];
  const stick = charSpec.species === "stickman";
  const sched = board ? boardSchedule(props.length, duration, continuous) : null;
  const reveal = sched ? figureReveal(sched, t) : null;
  const mascot = (
    <foreignObject x={-s / 2} y={lying ? -s * 0.6 : -s * 1.2} width={s} height={s * 1.25} style={{ overflow: "visible" }}>
      <div style={{ width: s, filter: board && !stick ? "grayscale(1) contrast(1.15)" : undefined, opacity: board && !stick ? Math.min(1, (reveal ?? 1) * 1.5) : 1 }}>
        <Character spec={charSpec} t={t} pose={activePose} size={s} words={words ?? undefined} action={activeAction} look={look} reveal={stick ? reveal : null} />
      </div>
    </foreignObject>
  );
  // Đạo cụ hiện lần lượt (một thay đổi mỗi lúc) ở kiểu bảng trắng / trắng đen
  const appear = (i: number) => {
    if (!sched) return 1;
    const at = sched.props[i] ?? 0;
    return Math.max(0, Math.min(1, (t - at) / 0.18));
  };
  // Người que: đạo cụ cầm tay đi theo đúng bàn tay của khung xương
  const hands = stick ? stickHands(activeAction, activePose, t) : null;
  const toGroup = (p: { x: number; y: number }) => ({ x: ((p.x - 100) * s) / 200, y: ((p.y - 240) * s) / 200 });
  const stickHead = stick ? toGroup(stickJoints(stickPose(activeAction, activePose, t)).head) : null;
  const placed = props.map((id, i) => ({ id, i, ...placeProp(id, x0 + m.dx, s, lift) }));
  const inkFilter = board ? "url(#board-ink)" : look === "paint" ? "url(#paint-paper)" : undefined;
  const shownWords = sched ? wordsShown(caption, words, t, sched.textFrom, duration) : null;
  const captionText = shownWords == null ? caption : caption.split(/\s+/).filter(Boolean).slice(0, shownWords).join(" ");
  const capTop = acting.caption_position === "bottom" ? height * 0.66 : height * 0.065;

  return (
    <AbsoluteFill data-testid={`acting-${spec.id}`}>
      <svg width={width} height={height} viewBox={`0 ${vbY} 1080 ${vbH}`} preserveAspectRatio="xMidYMid slice">
        <SettingDefs accent={rig.accent} />
        <defs>
          {/* Dấu hiệu (?, Zzz, nốt nhạc...) không lên vùng chữ phía trên đầu */}
          <clipPath id="marks-clip">
            <rect x={-200} y={marksCeilingSvg({ width, height })} width={1480} height={4000} />
          </clipPath>
          <filter id="board-ink" colorInterpolationFilters="sRGB">
            <feColorMatrix type="saturate" values="0" />
            <feComponentTransfer>
              <feFuncR type="linear" slope="1.25" intercept="-0.08" />
              <feFuncG type="linear" slope="1.25" intercept="-0.08" />
              <feFuncB type="linear" slope="1.25" intercept="-0.08" />
            </feComponentTransfer>
          </filter>
          <filter id="paint-paper" x="-5%" y="-5%" width="110%" height="110%">
            <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves={2} seed={7} result="n" />
            <feDisplacementMap in="SourceGraphic" in2="n" scale={6} result="d" />
            <feColorMatrix in="d" type="matrix" values="0.95 0.08 0.02 0 0.03  0.05 0.9 0.05 0 0.02  0.02 0.06 0.8 0 0  0 0 0 1 0" />
          </filter>
          <filter id="paper-grain">
            <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves={1} seed={3} />
            <feColorMatrix type="matrix" values="0 0 0 0 0.45  0 0 0 0 0.35  0 0 0 0 0.2  0 0 0 0.09 0" />
          </filter>
        </defs>
        <g transform={`translate(${540 + cam.x} ${960}) scale(${cam.scale}) translate(-540 -960)`}>
          {board ? (
            <>
              <LightStage look={look} t={t} />
              {/* Bảng trắng / trắng đen: bối cảnh vẽ mờ như nét chì để mỗi cảnh một nơi, không chỉ nền trắng */}
              {stage !== "studio" ? (
                <g data-testid={`board-stage-${stage}`} filter="url(#board-ink)" opacity={0.3}>
                  <StageArt stage={stage} color={rig.color} accent={rig.accent} t={t} />
                </g>
              ) : null}
            </>
          ) : (
            <g filter={look === "paint" ? "url(#paint-paper)" : undefined}>
              <StageArt stage={stage} color={rig.color} accent={rig.accent} t={t} />
            </g>
          )}
          {placed.filter((p) => !p.front).map((p) => (
            <g key={p.id} filter={inkFilter} opacity={appear(p.i)}>
              <PropArt id={p.id} x={p.x} y={p.y} scale={(p.scale ?? 1) * (0.85 + 0.15 * appear(p.i))} rotate={p.rotate} t={t} accent={rig.accent} />
            </g>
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
            <g data-testid="acting-mascot" transform={lying ? `translate(540 ${lieY}) rotate(${m.rot}) scale(${m.scale})` : `translate(${x0 + m.dx} ${FLOOR + 20 + m.dy}) rotate(${m.rot}) scale(${(continuous ? 1 : 0.75 + enter * 0.25) * m.scale})`}>
              {mascot}
              {props.includes("sunglasses") ? (
                <g filter={inkFilter} opacity={appear(props.indexOf("sunglasses"))}>
                  <PropArt id="sunglasses" x={stickHead ? stickHead.x : 0} y={stickHead ? stickHead.y : lying ? -s * 0.27 : -s * 0.87} scale={stickHead ? s / 700 : s / 385} t={t} accent={rig.accent} />
                </g>
              ) : null}
              {hands &&
                placed
                  .filter((p) => HELD.has(p.id))
                  .map((p) => {
                    const h = toGroup(hands.right);
                    return (
                      <g key={`held-${p.id}`} data-testid={`held-${p.id}`} filter={inkFilter} opacity={appear(p.i)}>
                        <PropArt id={p.id} x={h.x} y={h.y} scale={(p.scale ?? 1) * 0.8} rotate={p.rotate} t={t} accent={rig.accent} />
                      </g>
                    );
                  })}
              {spec.id === "sleep" && !stick ? (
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
          {placed.filter((p) => p.front && p.id !== "sunglasses" && (!HELD.has(p.id) || (!lying && !hands))).map((p) => (
            <g key={p.id} filter={inkFilter} opacity={appear(p.i)}>
              <PropArt id={p.id} x={p.x} y={p.y} scale={(p.scale ?? 1) * (0.85 + 0.15 * appear(p.i))} rotate={p.rotate} t={t} accent={rig.accent} />
            </g>
          ))}
          {(!sched || t > sched.textFrom) && (
            <g filter={inkFilter} clipPath="url(#marks-clip)">
              <ParticleLayer kind={spec.particles} t={t} head={head} accent={rig.accent} />
            </g>
          )}
        </g>
      </svg>
      {look === "paint" && (
        <svg width={width} height={height} style={{ position: "absolute", inset: 0 }}>
          <rect width="100%" height="100%" filter="url(#paper-grain)" />
        </svg>
      )}
      {/* làm tối nhẹ trên / dưới để tiêu đề và phụ đề trắng luôn đọc được */}
      {!board && <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(10,12,20,0.45), rgba(10,12,20,0) 22%, rgba(10,12,20,0) 66%, rgba(10,12,20,0.6))" }} />}
      {board && caption ? (
        <div
          data-testid="caption"
          data-words={shownWords ?? 0}
          style={{
            position: "absolute",
            top: capTop,
            width,
            padding: `0 ${80 * u}px`,
            textAlign: "center",
            color: BOARD_INK,
            fontFamily: "'Segoe Print', 'Comic Sans MS', 'Segoe UI', sans-serif",
            fontSize: 74 * u,
            fontWeight: 700,
            lineHeight: 1.2,
          }}
        >
          <span style={{ borderBottom: shownWords != null && shownWords >= caption.split(/\s+/).filter(Boolean).length ? `${8 * u}px solid #E11D48` : `${8 * u}px solid transparent` }}>{captionText || "\u00a0"}</span>
        </div>
      ) : null}
      {!board && caption ? (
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
