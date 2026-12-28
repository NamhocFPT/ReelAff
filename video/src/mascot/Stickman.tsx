/**
 * Người que: nhân vật vẽ bằng nét, cử động theo khung xương `stickRig` (mọi hoạt cảnh, đi / chạy,
 * khẩu hình theo lời đọc). Biến thể: tóc, phụ kiện (dùng chung với các loài khác), áo, màu nét.
 * Kiểu "bảng trắng" vẽ từng nét hiện dần, có đầu bút chạy theo nét đang vẽ.
 */
import { Extras, type Accessory, type Expression } from "./Character";
import type { Outfit } from "./Outfit";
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

export const Stickman: React.FC<StickmanProps> = ({ color, accent, t, size, pose = "idle", action, accessory, expression, outfit, outfitColor, hair, words, flip, look = "color", reveal }) => {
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
  const expr = (expression ?? "happy") as Expression;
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
            {faceF > 0.5 && (
              <g data-part="face" stroke={INK} fill={INK} strokeLinecap="round">
                {[-1, 1].map((k) =>
                  closed ? (
                    <path key={k} d={`M ${eyeX(k) - 4} ${eyeY} Q ${eyeX(k)} ${eyeY + 3} ${eyeX(k) + 4} ${eyeY}`} strokeWidth={2.5} fill="none" />
                  ) : (
                    <circle key={k} cx={eyeX(k)} cy={eyeY} r={pose === "surprised" || action === "surprised" ? 4 : 3} stroke="none" />
                  ),
                )}
                {expr !== "happy" && (
                  <g data-part="brows" strokeWidth={2.5} fill="none">
                    {[-1, 1].map((k) => (
                      <path key={k} d={expr === "calm" ? `M ${eyeX(k) - 4} ${eyeY - 8} L ${eyeX(k) + 4} ${eyeY - 8}` : expr === "cheeky" && k > 0 ? `M ${eyeX(k) - 4} ${eyeY - 10} Q ${eyeX(k)} ${eyeY - 14} ${eyeX(k) + 4} ${eyeY - 10}` : `M ${eyeX(k) - 4} ${eyeY - 8} Q ${eyeX(k)} ${eyeY - 12} ${eyeX(k) + 4} ${eyeY - 8}`} />
                    ))}
                  </g>
                )}
                <g data-part="mouth">
                  {mouth > 0.05 ? (
                    <ellipse cx={j.head.x + facing * 4} cy={j.head.y + 10} rx={5} ry={1.5 + mouth * 5} stroke="none" />
                  ) : action === "sad" ? (
                    <path d={`M ${j.head.x - 7} ${j.head.y + 13} Q ${j.head.x} ${j.head.y + 7} ${j.head.x + 7} ${j.head.y + 13}`} strokeWidth={2.5} fill="none" />
                  ) : (
                    <path d={`M ${j.head.x - 8 + facing * 4} ${j.head.y + 8} Q ${j.head.x + facing * 4} ${j.head.y + 15} ${j.head.x + 8 + facing * 4} ${j.head.y + 8}`} strokeWidth={2.5} fill="none" />
                  )}
                </g>
              </g>
            )}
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
