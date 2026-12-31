/**
 * Người que: nhân vật vẽ bằng nét, cử động theo khung xương `stickRig` (mọi hoạt cảnh, đi / chạy,
 * khẩu hình theo lời đọc). Biến thể: tóc, phụ kiện (dùng chung với các loài khác), áo, màu nét.
 * Kiểu "bảng trắng" vẽ từng nét hiện dần, có đầu bút chạy theo nét đang vẽ.
 */
import { Extras, type Accessory, type Expression } from "./Character";
import type { Outfit } from "./Outfit";
import { emotionFor, type FaceSpec, faceOf } from "./face";
import { blink, darken, mouthOpen, type Pose, type TimedWord } from "./pose";
import { type Pt, RIG, STROKES, stickJoints, stickPose, strokeProgress } from "./stickRig";

export const HAIRS = ["none", "short", "spiky", "long", "bun", "curly"] as const;
export type Hair = (typeof HAIRS)[number];
export const LOOKS = ["color", "mono", "whiteboard", "paint"] as const;
export type Look = (typeof LOOKS)[number];

const INK = "#1B1B1F";
/** Anchor của khung chung (Character.tsx) để dùng lại phụ kiện, thu nhỏ theo đầu người que. */
const CRITTER = { w: 200, h: 240, cx: 100, cy: 86, r: 46, eyeY: 82, eyeDx: 18, neckY: 128 };
const K = RIG.headR / CRITTER.r;

export interface StickmanProps {
  color: string;
  accent: string;
  t: number;
  size: number;
  pose?: Pose;
  action?: string | null;
  accessory?: Accessory | null;
  expression?: Expression | null;
  /** Cảm xúc của cảnh (12 loại, xem face.ts). Trống = theo tính cách nhân vật (expression). */
  emotion?: string | null;
  outfit?: Outfit | null;
  outfitColor?: string | null;
  hair?: Hair | string | null;
  words?: TimedWord[] | null;
  flip?: boolean;
  look?: Look | null;
  /** 0..1: tiến độ vẽ tay (chỉ kiểu bảng trắng / trắng đen). Trống = vẽ xong. */
  reveal?: number | null;
}

const lenOf = (pts: Pt[]) => pts.slice(1).reduce((s, p, i) => s + Math.hypot(p.x - pts[i].x, p.y - pts[i].y), 0);
function along(pts: Pt[], f: number): Pt {
  let left = lenOf(pts) * f;
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    if (left <= d || i === pts.length - 1) {
      const k = d ? Math.min(1, left / d) : 0;
      return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * k, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * k };
    }
    left -= d;
  }
  return pts[pts.length - 1];
}
const poly = (pts: Pt[]) => pts.map((p, i) => `${i ? "L" : "M"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");

function hairArt(hair: string, h: Pt, ink: string, fill: string) {
  const r = RIG.headR;
  switch (hair) {
    case "short":
      return <path data-part="hair-short" d={`M ${h.x - r} ${h.y - 2} Q ${h.x - r} ${h.y - r - 8} ${h.x} ${h.y - r - 6} Q ${h.x + r} ${h.y - r - 8} ${h.x + r} ${h.y - 2} Q ${h.x + r * 0.6} ${h.y - r * 0.6} ${h.x} ${h.y - r * 0.7} Q ${h.x - r * 0.6} ${h.y - r * 0.6} ${h.x - r} ${h.y - 2} Z`} fill={fill} stroke={ink} strokeWidth={3} strokeLinejoin="round" />;
    case "spiky":
      return <path data-part="hair-spiky" d={`M ${h.x - r} ${h.y - 4} L ${h.x - r * 0.8} ${h.y - r - 10} L ${h.x - r * 0.35} ${h.y - r + 2} L ${h.x} ${h.y - r - 14} L ${h.x + r * 0.35} ${h.y - r + 2} L ${h.x + r * 0.8} ${h.y - r - 10} L ${h.x + r} ${h.y - 4} Z`} fill={fill} stroke={ink} strokeWidth={3} strokeLinejoin="round" />;
    case "long":
      return <path data-part="hair-long" d={`M ${h.x - r - 3} ${h.y + r + 6} Q ${h.x - r - 8} ${h.y - r - 10} ${h.x} ${h.y - r - 6} Q ${h.x + r + 8} ${h.y - r - 10} ${h.x + r + 3} ${h.y + r + 6} L ${h.x + r - 4} ${h.y + 2} Q ${h.x} ${h.y - r * 0.8} ${h.x - r + 4} ${h.y + 2} Z`} fill={fill} stroke={ink} strokeWidth={3} strokeLinejoin="round" />;
    case "bun":
      return (
        <g data-part="hair-bun" fill={fill} stroke={ink} strokeWidth={3}>
          <circle cx={h.x} cy={h.y - r - 8} r={10} />
          <path d={`M ${h.x - r} ${h.y - 2} Q ${h.x} ${h.y - r - 14} ${h.x + r} ${h.y - 2} Q ${h.x} ${h.y - r * 0.55} ${h.x - r} ${h.y - 2} Z`} />
        </g>
      );
    case "curly":
      return (
        <g data-part="hair-curly" fill={fill} stroke={ink} strokeWidth={2.5}>
          {[-0.85, -0.45, 0, 0.45, 0.85].map((k, i) => (
            <circle key={i} cx={h.x + k * r} cy={h.y - r * (0.85 - Math.abs(k) * 0.35)} r={9} />
          ))}
        </g>
      );
    default:
      return null;
  }
}

function outfitArt(outfit: string, j: ReturnType<typeof stickJoints>, fill: string, ink: string) {
  if (outfit === "none") return null;
  const dx = j.hip.x - j.shoulder.x;
  const dy = j.hip.y - j.shoulder.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const at = (p: Pt, w: number): [Pt, Pt] => [{ x: p.x + nx * w, y: p.y + ny * w }, { x: p.x - nx * w, y: p.y - ny * w }];
  const [s1, s2] = at(j.shoulder, 15);
  const bottom = outfit === "apron" ? j.hip : { x: j.hip.x + (dx / len) * 6, y: j.hip.y + (dy / len) * 6 };
  const [h1, h2] = at(bottom, outfit === "raincoat" ? 20 : 13);
  const top = outfit === "apron" ? at({ x: (j.shoulder.x + j.hip.x) / 2, y: (j.shoulder.y + j.hip.y) / 2 }, 11) : [s1, s2];
  return (
    <g data-part={`outfit-${outfit}`} stroke={ink} strokeWidth={3} strokeLinejoin="round">
      <path d={`M ${top[0].x} ${top[0].y} L ${top[1].x} ${top[1].y} L ${h2.x} ${h2.y} L ${h1.x} ${h1.y} Z`} fill={fill} />
      {outfit === "suit" && <path d={`M ${j.shoulder.x} ${j.shoulder.y} l -4 10 l 4 22 l 4 -22 Z`} fill="#C1121F" />}
      {outfit === "sport" && <path d={`M ${s1.x} ${s1.y + 14} L ${s2.x} ${s2.y + 14}`} stroke="#FFFFFF" strokeWidth={4} />}
      {outfit === "hoodie" && <path d={`M ${s1.x} ${s1.y} Q ${j.neck.x} ${j.neck.y + 16} ${s2.x} ${s2.y}`} fill="none" />}
    </g>
  );
}

export const Stickman: React.FC<StickmanProps> = ({ color, accent, t, size, pose = "idle", action, accessory, expression, emotion, outfit, outfitColor, hair, words, flip, look = "color", reveal }) => {
  const sketch = look === "mono" || look === "whiteboard";
  const ink = sketch ? INK : look === "paint" ? darken(color, 0.35) : color;
  const skin = look === "paint" ? "#FFF6E8" : "#FFFFFF";
  const accentC = sketch ? "#4B5563" : accent;
  const p = stickPose(action, pose, t);
  const j = stickJoints(p);
  const done = reveal == null ? 1 : Math.max(0, Math.min(1, reveal));
  const prog = (name: (typeof STROKES)[number]) => strokeProgress(done, STROKES.indexOf(name));
  const lines: Record<string, Pt[]> = {
    torso: [j.neck, j.hip],
    armL: [j.shoulder, j.elbowL, j.handL],
    armR: [j.shoulder, j.elbowR, j.handR],
    legL: [j.hip, j.kneeL, j.footL],
    legR: [j.hip, j.kneeR, j.footR],
  };
  const sw = look === "paint" ? 8 : 7;
  const dash = (f: number) => (f >= 1 ? {} : { pathLength: 1, strokeDasharray: 1, strokeDashoffset: 1 - f });
  const headF = prog("head");
  const faceF = prog("face");
  const mouth = mouthOpen(words ?? undefined, t, pose);
  const closed = blink(t) > 0.5 || action === "sleep";
  const surprisedPose = pose === "surprised" || action === "surprised";
  // Cảnh "ngạc nhiên" / "buồn" (hành động) mà chưa có cảm xúc riêng: dùng nét mặt tương ứng
  const feel = emotionFor(emotion ?? (surprisedPose ? "surprised" : action === "sad" ? "sad" : action === "sleep" ? "sleepy" : null), expression);
  const face = faceOf(feel);
  const facing = p.facing;
  // Đầu bút: đang vẽ nét nào thì đi theo đầu nét đó
  let pen: Pt | null = null;
  if (look === "whiteboard" && done < 1) {
    const cur = STROKES.find((n) => prog(n) < 1) ?? "face";
    const f = prog(cur);
    if (cur === "head") {
      const ang = -Math.PI / 2 + f * Math.PI * 2;
      pen = { x: j.head.x + Math.cos(ang) * RIG.headR, y: j.head.y + Math.sin(ang) * RIG.headR };
    } else if (cur === "face") pen = { x: j.head.x, y: j.head.y + 8 };
    else pen = along(lines[cur], f);
  }
  const eyeX = (k: number) => j.head.x + k * CRITTER.eyeDx * K + facing * 5;
  const eyeY = j.head.y - 2;
  return (
    <div data-testid="character" data-species="stickman" data-look={look ?? "color"} style={{ position: "relative", width: size, height: size * 1.2 }}>
      <svg width={size} height={size * 1.2} viewBox="0 0 200 240" role="img" aria-label="Nhân vật người que" style={{ overflow: "visible", transform: flip ? "scaleX(-1)" : undefined }}>
        {outfit && outfit !== "none" && prog("torso") >= 1 && outfitArt(outfit, j, sketch ? "#E5E7EB" : outfitColor || accent, ink)}
        <g fill="none" stroke={ink} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
          {(["legL", "legR", "torso", "armL", "armR"] as const).map((n) => {
            const f = prog(n);
            return f > 0 ? <path key={n} data-part={n} d={poly(lines[n])} {...dash(f)} /> : null;
          })}
        </g>
        {headF > 0 && (
          <g data-part="head" transform={`rotate(${p.head} ${j.head.x} ${j.head.y})`}>
            {hair && hair !== "none" && headF >= 1 && hairArt(String(hair), j.head, ink, sketch ? "#374151" : darken(accent, 0.45))}
            <circle cx={j.head.x} cy={j.head.y} r={RIG.headR} fill={headF >= 1 ? skin : "none"} stroke={ink} strokeWidth={sw - 1} {...dash(headF)} transform={`rotate(-90 ${j.head.x} ${j.head.y})`} />
            {faceF > 0.5 && <StickFace face={face} feel={feel} hx={j.head.x} hy={j.head.y} eyeX={eyeX} eyeY={eyeY} facing={facing} closed={closed} mouth={mouth} t={t} detail={faceF >= 1} />}
            {accessory && accessory !== "none" && faceF >= 1 && (
              <g transform={`translate(${j.head.x} ${j.head.y}) scale(${K}) translate(${-CRITTER.cx} ${-CRITTER.cy})`}>
                <Extras a={CRITTER} accessory={accessory} expression="happy" accent={accentC} pose={pose} />
              </g>
            )}
          </g>
        )}
        {pen && (
          <g data-part="pen" transform={`translate(${pen.x} ${pen.y}) rotate(35)`}>
            <rect x={-4} y={-46} width={8} height={40} rx={3} fill="#2563EB" stroke={INK} strokeWidth={1.5} />
            <path d="M -4 -6 L 0 2 L 4 -6 Z" fill={INK} />
          </g>
        )}
      </svg>
    </div>
  );
};

/** Vị trí tay (khung 200x240) để gắn đạo cụ cầm tay đúng chỗ, theo đúng tư thế lúc `t`. */
export function stickHands(action: string | null | undefined, pose: Pose, t: number): { left: Pt; right: Pt } {
  const j = stickJoints(stickPose(action, pose, t));
  return { left: j.handL, right: j.handR };
}

const TEAR = "#5AB8F0";

/** Mặt người que: mắt / lông mày / miệng theo cảm xúc + nước mắt, mồ hôi, má đỏ, gân giận. */
const StickFace: React.FC<{
  face: FaceSpec;
  feel: string;
  hx: number;
  hy: number;
  eyeX: (k: number) => number;
  eyeY: number;
  facing: number;
  closed: boolean;
  mouth: number;
  t: number;
  detail: boolean;
}> = ({ face, feel, hx, hy, eyeX, eyeY, facing, closed, mouth, t, detail }) => {
  const r = face.eyeR;
  const mx = hx + facing * 4;
  const my = hy + 11;
  const eye = (k: number) => {
    const x = eyeX(k);
    const shut = closed && face.eyes !== "arc" && face.eyes !== "shut";
    if (shut || face.eyes === "half") {
      return (
        <g key={k} data-part="eye-half">
          <path d={`M ${x - r} ${eyeY} Q ${x} ${eyeY + 3} ${x + r} ${eyeY}`} strokeWidth={2.5} fill="none" />
          {face.eyes === "half" && !shut && <path d={`M ${x - r + 1} ${eyeY + 1} Q ${x} ${eyeY + 5} ${x + r - 1} ${eyeY + 1} Z`} stroke="none" />}
        </g>
      );
    }
    switch (face.eyes) {
      case "arc":
        return <path key={k} data-part="eye-arc" d={`M ${x - r} ${eyeY + 2} Q ${x} ${eyeY - r - 1} ${x + r} ${eyeY + 2}`} strokeWidth={3} fill="none" />;
      case "shut":
        // nhắm chặt: mắt trái ">", mắt phải "<"
        return <path key={k} data-part="eye-shut" d={`M ${x - k * r} ${eyeY - 4} L ${x + k * r * 0.7} ${eyeY} L ${x - k * r} ${eyeY + 4}`} strokeWidth={3} fill="none" strokeLinejoin="round" />;
      case "wide":
        return (
          <g key={k} data-part="eye-wide">
            <circle cx={x} cy={eyeY} r={r} fill="#FFFFFF" strokeWidth={2.2} />
            <circle cx={x + facing * 1.2} cy={eyeY + 0.5} r={r * 0.38} stroke="none" />
          </g>
        );
      default: {
        const lid = face.eyes === "squint" ? -1 : face.eyes === "droop" ? 1 : 0;
        return (
          <g key={k} data-part={`eye-${face.eyes}`}>
            <circle cx={x} cy={eyeY} r={r} stroke="none" />
            {detail && <circle data-part="eye-shine" cx={x + 1.6 + facing * 0.6} cy={eyeY - 1.7} r={Math.max(1.2, r * 0.32)} fill="#FFFFFF" stroke="none" />}
            {lid !== 0 && (
              // mí trên: giận thì xếch xuống phía giữa mặt, buồn thì xệ xuống phía ngoài
              <path
                data-part="eyelid"
                d={(() => {
                  const hi = lid < 0 ? x + k * (r + 1) : x - k * (r + 1);
                  const lo = lid < 0 ? x - k * (r + 1) : x + k * (r + 1);
                  return `M ${hi} ${eyeY - r - 2} L ${hi} ${eyeY - r + 1} L ${lo} ${eyeY - r * 0.05} L ${lo} ${eyeY - r - 2} Z`;
                })()}
                fill="#FFFFFF"
                stroke="none"
              />
            )}
          </g>
        );
      }
    }
  };
  const brow = (k: number) => {
    const x = eyeX(k);
    const y = eyeY - r - 5;
    const inner = -k; // phía giữa mặt
    switch (face.brows) {
      case "flat":
        return <path key={k} d={`M ${x - 5} ${y} L ${x + 5} ${y}`} />;
      case "up":
        return <path key={k} d={`M ${x - 5} ${y - 1} Q ${x} ${y - 7} ${x + 5} ${y - 1}`} />;
      case "angry":
        return <path key={k} d={`M ${x + inner * 6} ${y + 4} L ${x - inner * 5} ${y - 3}`} strokeWidth={3.4} />;
      case "worried":
        return <path key={k} d={`M ${x + inner * 6} ${y - 4} L ${x - inner * 5} ${y + 2}`} />;
      case "one":
        return k > 0 ? <path key={k} d={`M ${x - 5} ${y - 3} Q ${x} ${y - 10} ${x + 5} ${y - 3}`} /> : <path key={k} d={`M ${x - 5} ${y + 1} L ${x + 5} ${y + 1}`} />;
      default:
        return null;
    }
  };
  const talking = mouth > 0.05;
  const mouthArt = () => {
    if (talking) {
      const sad = face.mouth === "frown" || face.mouth === "wail";
      return sad ? (
        <path d={`M ${mx - 7} ${my + 4} Q ${mx} ${my - 4 - mouth * 4} ${mx + 7} ${my + 4} Z`} stroke="none" />
      ) : (
        <ellipse cx={mx} cy={my} rx={face.mouth === "grin" ? 7 : 5} ry={1.5 + mouth * 5} stroke="none" />
      );
    }
    switch (face.mouth) {
      case "grin":
        return <path d={`M ${mx - 8} ${my - 2} Q ${mx} ${my - 2} ${mx + 8} ${my - 2} Q ${mx + 6} ${my + 8} ${mx} ${my + 8} Q ${mx - 6} ${my + 8} ${mx - 8} ${my - 2} Z`} stroke="none" />;
      case "flat":
        return <path d={`M ${mx - 6} ${my + 1} L ${mx + 6} ${my + 1}`} strokeWidth={2.5} fill="none" />;
      case "frown":
        return <path d={`M ${mx - 7} ${my + 4} Q ${mx} ${my - 3} ${mx + 7} ${my + 4}`} strokeWidth={2.5} fill="none" />;
      case "o":
        return <ellipse cx={mx} cy={my + 1} rx={4} ry={5.5} stroke="none" />;
      case "wobble":
        return <path d={`M ${mx - 7} ${my + 2} q 2.3 -3 4.6 0 t 4.6 0 t 4.6 0`} strokeWidth={2.2} fill="none" />;
      case "teeth":
        return (
          <g>
            <rect x={mx - 8} y={my - 2} width={16} height={7} rx={2} fill="#FFFFFF" strokeWidth={2.2} />
            <path d={`M ${mx - 8} ${my + 1.5} L ${mx + 8} ${my + 1.5} M ${mx - 3} ${my - 2} L ${mx - 3} ${my + 5} M ${mx + 3} ${my - 2} L ${mx + 3} ${my + 5}`} strokeWidth={1.4} fill="none" />
          </g>
        );
      case "smirk":
        return <path d={`M ${mx - 6} ${my + 2} Q ${mx + 2} ${my + 5} ${mx + 8} ${my - 2}`} strokeWidth={2.5} fill="none" />;
      case "wail": {
        const w = 1 + Math.abs(Math.sin(t * 9)) * 0.25;
        return <path d={`M ${mx - 8} ${my + 6} Q ${mx} ${my - 6 * w} ${mx + 8} ${my + 6} Z`} stroke="none" />;
      }
      default:
        return <path d={`M ${mx - 8} ${my - 3} Q ${mx} ${my + 4} ${mx + 8} ${my - 3}`} strokeWidth={2.5} fill="none" />;
    }
  };
  return (
    <g data-part="face" data-emotion={feel} stroke={INK} fill={INK} strokeLinecap="round">
      {face.blush && (
        <g data-part="blush" fill="#F472B6" stroke="none" opacity={0.55}>
          {[-1, 1].map((k) => (
            <ellipse key={k} cx={eyeX(k) + k * 3} cy={eyeY + 8} rx={5} ry={2.6} />
          ))}
        </g>
      )}
      {[-1, 1].map(eye)}
      {face.brows !== "none" && (
        <g data-part="brows" strokeWidth={2.6} fill="none">
          {[-1, 1].map(brow)}
        </g>
      )}
      <g data-part="mouth">{mouthArt()}</g>
      {face.tears > 0 && (
        <g data-part="tears" fill={TEAR} stroke="none">
          {[-1, 1].map((k) =>
            face.tears === 2 ? (
              <path key={k} d={`M ${eyeX(k) - 2} ${eyeY + 3} L ${eyeX(k) + 2} ${eyeY + 3} L ${eyeX(k) + 3 + k * 2} ${eyeY + 24} Q ${eyeX(k) + k * 2} ${eyeY + 29} ${eyeX(k) - 3 + k * 2} ${eyeY + 24} Z`} opacity={0.85} />
            ) : k > 0 ? (
              <path key={k} d={`M ${eyeX(k)} ${eyeY + 6 + ((t * 9) % 10)} q 3 5 0 7 q -3 -2 0 -7 Z`} />
            ) : null,
          )}
        </g>
      )}
      {face.sweat && <path data-part="sweat" d={`M ${hx + 22} ${hy - 20} q 5 8 0 11 q -5 -3 0 -11 Z`} fill={TEAR} stroke={INK} strokeWidth={1.2} />}
      {face.vein && (
        <path data-part="vein" d={`M ${hx + 12} ${hy - 22} q 3 3 0 6 M ${hx + 9} ${hy - 19} q 3 -3 6 0 M ${hx + 18} ${hy - 22} q -3 3 0 6 M ${hx + 15} ${hy - 13} q 3 -3 6 0`} stroke="#DC2626" strokeWidth={2} fill="none" />
      )}
    </g>
  );
};
