import { Buddy } from "./Buddy";
import { CRITTER_BODY, type Outfit, OutfitLayer, PARROT_BODY, ROBOT_BODY } from "./Outfit";
import { Parrot } from "./Parrot";
import { type Hair, type Look, Stickman } from "./Stickman";
import { blink, bob, darken, lighten, mouthOpen, type Pose, type TimedWord, wingAngles } from "./pose";

/**
 * Thư viện nhân vật: mỗi nhân vật là một "vector rig" vẽ bằng code (không ảnh AI, không nhân vật
 * có sẵn). Cùng thông số (loài, màu, phụ kiện, biểu cảm) -> cùng một hình ở mọi tập.
 */
export const SPECIES = ["parrot", "cat", "dog", "owl", "bear", "robot", "cloud", "rabbit", "fox", "chicken", "penguin", "dino", "dolphin", "stickman"] as const;
export type Species = (typeof SPECIES)[number];
export const ACCESSORIES = ["none", "glasses", "hat", "cap", "scarf", "bow", "headphones", "crown", "bowtie", "flower"] as const;
export { OUTFITS, type Outfit } from "./Outfit";
export type Accessory = (typeof ACCESSORIES)[number];
export const EXPRESSIONS = ["happy", "cheeky", "calm", "excited"] as const;
export type Expression = (typeof EXPRESSIONS)[number];

export interface CharacterSpec {
  species?: Species | null;
  color: string;
  accent: string;
  accessory?: Accessory | null;
  expression?: Expression | null;
  /** Cảm xúc của cảnh (người que vẽ nét mặt riêng, xem face.ts). */
  emotion?: string | null;
  outfit?: Outfit | null;
  outfitColor?: string | null;
  /** Kiểu tóc (người que). */
  hair?: Hair | string | null;
}

export interface CharacterProps {
  spec: CharacterSpec;
  /** Thời điểm hiện tại (giây) trong cảnh. */
  t: number;
  pose?: Pose;
  size: number;
  words?: TimedWord[] | null;
  /** Đang nói (mây: miệng mấp máy). Loài khác: mấp máy khi có `words`. */
  talking?: boolean;
  flip?: boolean;
  /** Hoạt cảnh đang diễn (người que cử động theo từng hành động). */
  action?: string | null;
  /** Phong cách hình: màu | trắng đen | bảng trắng | màu vẽ tay. */
  look?: Look | null;
  /** 0..1: vẽ tay hiện dần (người que). */
  reveal?: number | null;
}

const INK = "#1B1B1F";

/** Vị trí đầu/mắt của từng loài trong hệ toạ độ SVG của nó (để gắn phụ kiện đúng chỗ). */
interface Anchor {
  w: number;
  h: number;
  cx: number;
  cy: number;
  r: number;
  eyeY: number;
  eyeDx: number;
  neckY: number;
}

const ANCHOR: Record<Species, Anchor> = {
  parrot: { w: 200, h: 240, cx: 100, cy: 82, r: 44, eyeY: 76, eyeDx: 20, neckY: 122 },
  cloud: { w: 200, h: 200, cx: 100, cy: 92, r: 62, eyeY: 108, eyeDx: 22, neckY: 160 },
  cat: { w: 200, h: 240, cx: 100, cy: 86, r: 46, eyeY: 82, eyeDx: 18, neckY: 128 },
  dog: { w: 200, h: 240, cx: 100, cy: 86, r: 46, eyeY: 82, eyeDx: 18, neckY: 128 },
  owl: { w: 200, h: 240, cx: 100, cy: 86, r: 48, eyeY: 82, eyeDx: 20, neckY: 130 },
  bear: { w: 200, h: 240, cx: 100, cy: 86, r: 46, eyeY: 82, eyeDx: 18, neckY: 128 },
  robot: { w: 200, h: 240, cx: 100, cy: 84, r: 46, eyeY: 82, eyeDx: 20, neckY: 130 },
  rabbit: { w: 200, h: 240, cx: 100, cy: 88, r: 44, eyeY: 84, eyeDx: 18, neckY: 128 },
  fox: { w: 200, h: 240, cx: 100, cy: 86, r: 46, eyeY: 82, eyeDx: 18, neckY: 128 },
  chicken: { w: 200, h: 240, cx: 100, cy: 86, r: 44, eyeY: 80, eyeDx: 17, neckY: 126 },
  penguin: { w: 200, h: 240, cx: 100, cy: 86, r: 46, eyeY: 80, eyeDx: 17, neckY: 128 },
  dino: { w: 200, h: 240, cx: 100, cy: 86, r: 46, eyeY: 80, eyeDx: 19, neckY: 128 },
  dolphin: { w: 200, h: 240, cx: 100, cy: 86, r: 46, eyeY: 80, eyeDx: 19, neckY: 128 },
  stickman: { w: 200, h: 240, cx: 100, cy: 71, r: 25, eyeY: 69, eyeDx: 10, neckY: 96 },
};

export function speciesOf(spec: CharacterSpec): Species {
  return spec.species && (SPECIES as readonly string[]).includes(spec.species) ? spec.species : "parrot";
}

/** Đầu nghiêng giống hệt Parrot.tsx để phụ kiện bám theo đầu. */
export function headTilt(pose: Pose, t: number): number {
  return pose === "thinking" ? -10 : pose === "surprised" ? 0 : Math.sin(t * 1.7) * 3;
}

/** Phụ kiện + lông mày (biểu cảm) vẽ theo anchor của loài. */
export const Extras: React.FC<{ a: Anchor; accessory: Accessory; expression: Expression; accent: string; pose: Pose }> = ({ a, accessory, expression, accent, pose }) => {
  const { cx, cy, r, eyeY, eyeDx, neckY } = a;
  const browY = eyeY - 22;
  const brows =
    pose === "surprised" || expression === "happy" ? null : (
      <g data-part="brows" stroke={INK} strokeWidth={4} strokeLinecap="round" fill="none">
        {expression === "calm" && (
          <>
            <path d={`M ${cx - eyeDx - 9} ${browY + 2} L ${cx - eyeDx + 9} ${browY + 2}`} />
            <path d={`M ${cx + eyeDx - 9} ${browY + 2} L ${cx + eyeDx + 9} ${browY + 2}`} />
          </>
        )}
        {expression === "cheeky" && (
          <>
            <path d={`M ${cx - eyeDx - 9} ${browY + 4} L ${cx - eyeDx + 9} ${browY + 1}`} />
            <path d={`M ${cx + eyeDx - 9} ${browY - 4} Q ${cx + eyeDx} ${browY - 10} ${cx + eyeDx + 9} ${browY - 3}`} />
          </>
        )}
        {expression === "excited" && (
          <>
            <path d={`M ${cx - eyeDx - 9} ${browY} Q ${cx - eyeDx} ${browY - 9} ${cx - eyeDx + 9} ${browY}`} />
            <path d={`M ${cx + eyeDx - 9} ${browY} Q ${cx + eyeDx} ${browY - 9} ${cx + eyeDx + 9} ${browY}`} />
          </>
        )}
      </g>
    );
  let acc: React.ReactNode = null;
  if (accessory === "glasses") {
    acc = (
      <g data-part="glasses" fill="rgba(255,255,255,0.18)" stroke={INK} strokeWidth={4}>
        <circle cx={cx - eyeDx} cy={eyeY} r={15} />
        <circle cx={cx + eyeDx} cy={eyeY} r={15} />
        <path d={`M ${cx - eyeDx + 15} ${eyeY} Q ${cx} ${eyeY - 6} ${cx + eyeDx - 15} ${eyeY}`} fill="none" />
      </g>
    );
  } else if (accessory === "hat") {
    const top = cy - r * 0.78;
    acc = (
      <g data-part="hat" stroke={INK} strokeWidth={3} strokeLinejoin="round">
        <path d={`M ${cx - r * 0.62} ${top} L ${cx - r * 0.5} ${top - r * 0.62} Q ${cx} ${top - r * 0.8} ${cx + r * 0.5} ${top - r * 0.62} L ${cx + r * 0.62} ${top} Z`} fill={darken(accent, 0.35)} />
        <rect x={cx - r * 0.6} y={top - r * 0.2} width={r * 1.2} height={r * 0.16} fill={accent} />
        <ellipse cx={cx} cy={top} rx={r * 1.12} ry={r * 0.16} fill={darken(accent, 0.35)} />
      </g>
    );
  } else if (accessory === "cap") {
    const top = cy - r * 0.62;
    acc = (
      <g data-part="cap" stroke={INK} strokeWidth={3} strokeLinejoin="round">
        <path d={`M ${cx - r * 0.86} ${top} Q ${cx} ${top - r * 0.95} ${cx + r * 0.86} ${top} Z`} fill={accent} />
        <path d={`M ${cx + r * 0.3} ${top} Q ${cx + r * 1.2} ${top - 4} ${cx + r * 1.3} ${top + 10} L ${cx + r * 0.4} ${top + 8} Z`} fill={darken(accent, 0.2)} />
        <circle cx={cx} cy={top - r * 0.45} r={4} fill={darken(accent, 0.3)} />
      </g>
    );
  } else if (accessory === "scarf") {
    acc = (
      <g data-part="scarf" stroke={INK} strokeWidth={3} strokeLinejoin="round" fill={accent}>
        <path d={`M ${cx - r * 0.85} ${neckY - 8} Q ${cx} ${neckY + 10} ${cx + r * 0.85} ${neckY - 8} L ${cx + r * 0.85} ${neckY + 8} Q ${cx} ${neckY + 26} ${cx - r * 0.85} ${neckY + 8} Z`} />
        <path d={`M ${cx + r * 0.35} ${neckY + 10} L ${cx + r * 0.55} ${neckY + 48} L ${cx + r * 0.8} ${neckY + 42} L ${cx + r * 0.62} ${neckY + 6} Z`} />
      </g>
    );
  } else if (accessory === "bow") {
    const bx = cx + r * 0.62;
    const by = cy - r * 0.72;
    acc = (
      <g data-part="bow" stroke={INK} strokeWidth={3} strokeLinejoin="round" fill={accent}>
        <path d={`M ${bx} ${by} L ${bx - 22} ${by - 14} L ${bx - 22} ${by + 14} Z`} />
        <path d={`M ${bx} ${by} L ${bx + 22} ${by - 14} L ${bx + 22} ${by + 14} Z`} />
        <circle cx={bx} cy={by} r={6} />
      </g>
    );
  } else if (accessory === "headphones") {
    acc = (
      <g data-part="headphones" stroke={INK} strokeWidth={3}>
        <path d={`M ${cx - r * 1.02} ${cy + 4} Q ${cx - r * 1.05} ${cy - r * 1.25} ${cx} ${cy - r * 1.18} Q ${cx + r * 1.05} ${cy - r * 1.25} ${cx + r * 1.02} ${cy + 4}`} fill="none" strokeWidth={7} />
        <rect x={cx - r * 1.18} y={cy - 12} width={20} height={32} rx={8} fill={accent} />
        <rect x={cx + r * 1.18 - 20} y={cy - 12} width={20} height={32} rx={8} fill={accent} />
      </g>
    );
  }
  if (accessory === "crown") {
    const top = cy - r * 0.86;
    acc = (
      <g data-part="crown" stroke={INK} strokeWidth={3} strokeLinejoin="round">
        <path d={`M ${cx - r * 0.55} ${top} L ${cx - r * 0.6} ${top - r * 0.55} L ${cx - r * 0.28} ${top - r * 0.28} L ${cx} ${top - r * 0.7} L ${cx + r * 0.28} ${top - r * 0.28} L ${cx + r * 0.6} ${top - r * 0.55} L ${cx + r * 0.55} ${top} Z`} fill="#FFD23F" />
        <circle cx={cx} cy={top - r * 0.14} r={4} fill={accent} />
      </g>
    );
  } else if (accessory === "bowtie") {
    acc = (
      <g data-part="bowtie" stroke={INK} strokeWidth={3} strokeLinejoin="round" fill={accent}>
        <path d={`M ${cx} ${neckY + 4} L ${cx - 20} ${neckY - 8} L ${cx - 20} ${neckY + 16} Z`} />
        <path d={`M ${cx} ${neckY + 4} L ${cx + 20} ${neckY - 8} L ${cx + 20} ${neckY + 16} Z`} />
        <circle cx={cx} cy={neckY + 4} r={5} />
      </g>
    );
  } else if (accessory === "flower") {
    const fx = cx - r * 0.62;
    const fy = cy - r * 0.7;
    acc = (
      <g data-part="flower" stroke={INK} strokeWidth={2}>
        {[0, 72, 144, 216, 288].map((a) => (
          <circle key={a} cx={fx + Math.cos((a * Math.PI) / 180) * 9} cy={fy + Math.sin((a * Math.PI) / 180) * 9} r={7} fill={lighten(accent, 0.45)} />
        ))}
        <circle cx={fx} cy={fy} r={6} fill="#FFD23F" />
      </g>
    );
  }
  return (
    <>
      {brows}
      {acc}
    </>
  );
};

const BEAK = "#FF9F1C";
const BIRDLIKE = new Set(["chicken", "penguin"]);

/** Các loài mới (mèo, cún, cú, gấu, robot, thỏ, cáo, gà, cánh cụt, khủng long, cá heo) dùng chung
 * một khung: thân, tay, đầu, mặt; mỗi loài khác ở tai/mào/vây/đuôi/mũi. */
const Critter: React.FC<{
  species: Exclude<Species, "parrot" | "cloud">;
  t: number;
  pose: Pose;
  color: string;
  accent: string;
  expression: Expression;
  words?: TimedWord[] | null;
  outfit?: Outfit | null;
  outfitColor?: string | null;
}> = ({ species, t, pose, color, accent, expression, words, outfit, outfitColor }) => {
  const arms = wingAngles(pose, t);
  const eyeClose = Math.max(blink(t, species.length * 0.37), expression === "calm" ? 0.35 : 0);
  const mouth = mouthOpen(words ?? undefined, t, pose);
  const belly = lighten(color, 0.55);
  const shade = darken(color, 0.15);
  const surprised = pose === "surprised";
  const look = pose === "point_left" ? -3 : pose === "point_right" ? 3 : 0;
  const eyeR = surprised || expression === "excited" ? 12 : 10;
  const a = ANCHOR[species];
  const robot = species === "robot";

  const arm = (side: "left" | "right") => {
    const angle = side === "left" ? -arms.left : arms.right;
    const sx = side === "left" ? 62 : 138;
    const dir = side === "left" ? -1 : 1;
    return (
      <g transform={`rotate(${angle} ${sx} 136)`} data-part={`arm-${side}`}>
        <rect x={sx + (dir < 0 ? -18 : 2)} y={132} width={16} height={58} rx={robot ? 4 : 8} fill={robot ? lighten(color, 0.2) : shade} stroke={INK} strokeWidth={3} />
        <circle cx={sx + dir * 10} cy={192} r={10} fill={robot ? accent : shade} stroke={INK} strokeWidth={3} />
      </g>
    );
  };

  const ears = () => {
    if (species === "cat")
      return (
        <g data-part="ears" stroke={INK} strokeWidth={3} strokeLinejoin="round">
          <path d="M 62 64 L 66 22 L 96 46 Z" fill={color} />
          <path d="M 138 64 L 134 22 L 104 46 Z" fill={color} />
          <path d="M 69 52 L 71 33 L 86 45 Z" fill="#FF8FA3" stroke="none" />
          <path d="M 131 52 L 129 33 L 114 45 Z" fill="#FF8FA3" stroke="none" />
        </g>
      );
    if (species === "dog")
      return (
        <g data-part="ears" stroke={INK} strokeWidth={3} transform={`rotate(${Math.sin(t * 3) * 3} 100 60)`}>
          <ellipse cx={56} cy={84} rx={16} ry={34} fill={darken(color, 0.3)} transform="rotate(18 56 84)" />
          <ellipse cx={144} cy={84} rx={16} ry={34} fill={darken(color, 0.3)} transform="rotate(-18 144 84)" />
        </g>
      );
    if (species === "bear")
      return (
        <g data-part="ears" stroke={INK} strokeWidth={3}>
          <circle cx={64} cy={48} r={17} fill={color} />
          <circle cx={136} cy={48} r={17} fill={color} />
          <circle cx={64} cy={48} r={8} fill={belly} stroke="none" />
          <circle cx={136} cy={48} r={8} fill={belly} stroke="none" />
        </g>
      );
    if (species === "owl")
      return (
        <g data-part="ears" stroke={INK} strokeWidth={3} strokeLinejoin="round" fill={shade}>
          <path d="M 60 56 L 58 28 L 84 44 Z" />
          <path d="M 140 56 L 142 28 L 116 44 Z" />
        </g>
      );
    if (species === "rabbit")
      return (
        <g data-part="ears" stroke={INK} strokeWidth={3}>
          <g transform={`rotate(${-8 + Math.sin(t * 2.4) * 4} 82 50)`}>
            <ellipse cx={82} cy={22} rx={13} ry={36} fill={color} />
            <ellipse cx={82} cy={24} rx={6} ry={26} fill="#FF8FA3" stroke="none" />
          </g>
          <g transform={`rotate(${8 - Math.sin(t * 2.4 + 1) * 4} 118 50)`}>
            <ellipse cx={118} cy={22} rx={13} ry={36} fill={color} />
            <ellipse cx={118} cy={24} rx={6} ry={26} fill="#FF8FA3" stroke="none" />
          </g>
        </g>
      );
    if (species === "fox")
      return (
        <g data-part="ears" stroke={INK} strokeWidth={3} strokeLinejoin="round">
          <path d="M 58 70 L 62 18 L 98 46 Z" fill={color} />
          <path d="M 142 70 L 138 18 L 102 46 Z" fill={color} />
          <path d="M 63 30 L 62 18 L 74 27 Z" fill={INK} stroke="none" />
          <path d="M 137 30 L 138 18 L 126 27 Z" fill={INK} stroke="none" />
          <path d="M 67 56 L 68 36 L 86 47 Z" fill="#FFF4E6" stroke="none" />
          <path d="M 133 56 L 132 36 L 114 47 Z" fill="#FFF4E6" stroke="none" />
        </g>
      );
    if (species === "chicken")
      return (
        <g data-part="comb" stroke={INK} strokeWidth={3} strokeLinejoin="round" fill="#E63946">
          <path d="M 84 46 C 80 28 92 22 96 34 C 96 18 110 18 108 34 C 114 22 126 30 116 46 Z" />
        </g>
      );
    if (species === "dino")
      return (
        <g data-part="spikes" stroke={INK} strokeWidth={3} strokeLinejoin="round" fill={accent}>
          <path d="M 80 46 L 86 26 L 94 42 Z" />
          <path d="M 94 41 L 100 18 L 108 41 Z" />
          <path d="M 108 42 L 116 26 L 121 47 Z" />
        </g>
      );
    if (species === "dolphin")
      return (
        <g data-part="fin" stroke={INK} strokeWidth={3} strokeLinejoin="round">
          <path d="M 96 44 C 100 20 116 10 128 8 C 120 22 118 34 120 48 Z" fill={darken(color, 0.2)} />
        </g>
      );
    if (species === "penguin") return null;
    return (
      <g data-part="antenna" stroke={INK} strokeWidth={3}>
        <line x1={100} y1={38} x2={100} y2={18} />
        <circle cx={100} cy={14} r={7} fill={accent} opacity={0.6 + 0.4 * Math.abs(Math.sin(t * 4))} />
      </g>
    );
  };

  const eye = (cx: number) => (
    <g key={cx} data-part="eye" transform={`translate(${cx} ${a.eyeY}) scale(1 ${1 - eyeClose * 0.9})`}>
      {species === "owl" && <circle r={eyeR + 9} fill={lighten(accent, 0.5)} stroke={INK} strokeWidth={2.5} />}
      {robot ? (
        <rect x={-eyeR} y={-eyeR * 0.7} width={eyeR * 2} height={eyeR * 1.4} rx={4} fill={accent} />
      ) : (
        <>
          <circle r={eyeR + 3} fill="#fff" stroke={INK} strokeWidth={2.5} />
          <circle cx={look} r={eyeR * 0.6} fill={INK} />
          <circle cx={look + 2.5} cy={-3} r={2.3} fill="#fff" />
        </>
      )}
    </g>
  );

  const cheekyWink = expression === "cheeky" && !surprised;
  return (
    <g>
      {species === "cat" && (
        <path data-part="tail" d={`M 140 200 C 176 196 ${180 + Math.sin(t * 3) * 6} 160 166 140`} stroke={INK} strokeWidth={14} fill="none" strokeLinecap="round" />
      )}
      {species === "cat" && <path d={`M 140 200 C 176 196 ${180 + Math.sin(t * 3) * 6} 160 166 140`} stroke={color} strokeWidth={8} fill="none" strokeLinecap="round" />}
      {species === "fox" && (
        <g data-part="tail" transform={`rotate(${Math.sin(t * 2.6) * 6} 140 196)`} stroke={INK} strokeWidth={3} strokeLinejoin="round">
          <path d="M 136 200 C 186 206 196 150 170 128 C 172 156 160 176 132 182 Z" fill={color} />
          <path d="M 170 128 C 182 140 184 152 182 162 C 176 156 172 146 170 128 Z" fill="#FFF4E6" />
        </g>
      )}
      {species === "dino" && (
        <path data-part="tail" d={`M 136 196 C 172 204 ${190 + Math.sin(t * 2) * 4} 190 196 168 C 178 184 160 186 140 176 Z`} fill={color} stroke={INK} strokeWidth={3} strokeLinejoin="round" />
      )}
      {species === "rabbit" && <circle data-part="tail" cx={146} cy={196} r={13} fill={belly} stroke={INK} strokeWidth={3} />}
      {/* Chân (cá heo: đuôi vây) */}
      {species === "dolphin" ? (
        <path data-part="flukes" d="M 100 204 C 84 214 66 218 60 226 C 80 228 94 222 100 214 C 106 222 120 228 140 226 C 134 218 116 214 100 204 Z" fill={darken(color, 0.2)} stroke={INK} strokeWidth={3} strokeLinejoin="round" />
      ) : (
        <g data-part="feet" fill={BIRDLIKE.has(species) ? BEAK : shade} stroke={INK} strokeWidth={3}>
          <ellipse cx={80} cy={212} rx={18} ry={10} />
          <ellipse cx={120} cy={212} rx={18} ry={10} />
        </g>
      )}
      {arm("left")}
      <g data-part="body">
        {robot ? (
          <rect x={56} y={118} width={88} height={92} rx={18} fill={color} stroke={INK} strokeWidth={3} />
        ) : (
          <ellipse cx={100} cy={164} rx={48} ry={50} fill={color} stroke={INK} strokeWidth={3} />
        )}
        {robot ? (
          <rect x={76} y={140} width={48} height={40} rx={8} fill={lighten(accent, 0.6)} stroke={INK} strokeWidth={2} />
        ) : (
          <ellipse cx={100} cy={174} rx={30} ry={32} fill={belly} />
        )}
        {species === "owl" && (
          <g stroke={shade} strokeWidth={3} fill="none">
            <path d="M 86 164 q 6 6 12 0" />
            <path d="M 102 164 q 6 6 12 0" />
            <path d="M 94 178 q 6 6 12 0" />
          </g>
        )}
      </g>
      <OutfitLayer outfit={outfit} color={outfitColor} accent={accent} body={robot ? ROBOT_BODY : CRITTER_BODY} id={species} />
      {arm("right")}
      <g data-part="head" transform={`rotate(${headTilt(pose, t)} 100 100)`}>
        {ears()}
        {robot ? (
          <rect x={a.cx - a.r} y={a.cy - a.r * 0.95} width={a.r * 2} height={a.r * 1.8} rx={16} fill={color} stroke={INK} strokeWidth={3} />
        ) : (
          <circle cx={a.cx} cy={a.cy} r={a.r} fill={color} stroke={INK} strokeWidth={3} />
        )}
        {robot && <rect x={a.cx - a.r * 0.78} y={a.cy - a.r * 0.62} width={a.r * 1.56} height={a.r * 1.2} rx={12} fill="#1E2433" />}
        {species === "dog" || species === "bear" || species === "fox" ? <ellipse cx={100} cy={102} rx={24} ry={17} fill={species === "fox" ? "#FFF4E6" : belly} /> : null}
        {species === "penguin" && <ellipse cx={100} cy={96} rx={30} ry={30} fill="#FFFFFF" />}
        {species === "dolphin" && <ellipse cx={100} cy={106} rx={26} ry={14} fill={lighten(color, 0.35)} stroke={INK} strokeWidth={2.5} />}
        {!robot && (
          <>
            <circle cx={70} cy={100} r={7} fill="#FF8FA3" opacity={0.65} />
            <circle cx={130} cy={100} r={7} fill="#FF8FA3" opacity={0.65} />
          </>
        )}
        {cheekyWink ? (
          <>
            {eye(a.cx - a.eyeDx)}
            <path d={`M ${a.cx + a.eyeDx - 10} ${a.eyeY} Q ${a.cx + a.eyeDx} ${a.eyeY - 8} ${a.cx + a.eyeDx + 10} ${a.eyeY}`} stroke={INK} strokeWidth={4} fill="none" strokeLinecap="round" />
          </>
        ) : (
          [a.cx - a.eyeDx, a.cx + a.eyeDx].map(eye)
        )}
        {/* Mũi / mỏ */}
        {species === "owl" ? (
          <path d="M 94 94 L 106 94 L 100 106 Z" fill="#FF9F1C" stroke={INK} strokeWidth={2.5} strokeLinejoin="round" />
        ) : species === "cat" ? (
          <path d="M 95 94 L 105 94 L 100 100 Z" fill="#FF8FA3" stroke={INK} strokeWidth={2} />
        ) : species === "dog" || species === "bear" || species === "fox" ? (
          <ellipse cx={100} cy={95} rx={8} ry={6} fill={INK} />
        ) : species === "rabbit" ? (
          <path d="M 95 94 L 105 94 L 100 100 Z" fill="#FF8FA3" stroke={INK} strokeWidth={2} />
        ) : BIRDLIKE.has(species) ? (
          <path d="M 90 92 L 110 92 L 100 106 Z" fill={BEAK} stroke={INK} strokeWidth={2.5} strokeLinejoin="round" />
        ) : null}
        {species === "chicken" && <path data-part="wattle" d="M 98 106 C 94 116 100 122 104 114 Z" fill="#E63946" stroke={INK} strokeWidth={2} />}
        {/* Miệng */}
        <g data-part="mouth">
          {mouth > 0.05 || surprised ? (
            <ellipse cx={100} cy={110} rx={robot ? 12 : 9} ry={3 + Math.max(mouth, surprised ? 0.7 : 0) * 9} fill={robot ? accent : INK} />
          ) : robot ? (
            <rect x={88} y={106} width={24} height={4} rx={2} fill={accent} />
          ) : cheekyWink ? (
            <path d="M 90 108 Q 104 116 112 104" stroke={INK} strokeWidth={4} fill="none" strokeLinecap="round" />
          ) : (
            <path d="M 89 106 Q 100 116 111 106" stroke={INK} strokeWidth={4} fill="none" strokeLinecap="round" />
          )}
        </g>
        <Extras a={a} accessory="none" expression={expression} accent={accent} pose={pose} />
      </g>
      {pose === "thinking" && (
        <g data-part="thought" opacity={0.9}>
          <circle cx={160} cy={40} r={6} fill="#fff" stroke={INK} strokeWidth={2} />
          <circle cx={174} cy={22} r={9} fill="#fff" stroke={INK} strokeWidth={2} />
        </g>
      )}
    </g>
  );
};

/**
 * Vẽ một nhân vật theo thông số. Vẹt / Mây dùng hình gốc (giữ nguyên nhận diện cũ), các loài
 * khác dùng khung chung. Phụ kiện và lông mày vẽ chồng theo vị trí đầu của từng loài.
 */
export const Character: React.FC<CharacterProps> = ({ spec, t, pose = "idle", size, words, talking, flip = false, action, look, reveal }) => {
  const species = speciesOf(spec);
  if (species === "stickman") {
    return (
      <Stickman color={spec.color} accent={spec.accent} t={t} size={size} pose={pose} action={action} accessory={spec.accessory} expression={spec.expression} emotion={spec.emotion} outfit={spec.outfit} outfitColor={spec.outfitColor} hair={spec.hair} words={words} flip={flip} look={look} reveal={reveal} />
    );
  }
  const accessory = (spec.accessory ?? "none") as Accessory;
  const expression = (spec.expression ?? "happy") as Expression;
  const a = ANCHOR[species];
  const overlay = (tilt: number, dy: number, expr: Expression = expression) => (
    <svg
      viewBox={`0 0 ${a.w} ${a.h}`}
      width={size}
      height={(size * a.h) / a.w}
      style={{ position: "absolute", left: 0, top: 0, overflow: "visible", pointerEvents: "none", transform: `${flip ? "scaleX(-1) " : ""}translateY(${dy}px)` }}
    >
      <g transform={`rotate(${tilt} 100 100)`}>
        <Extras a={a} accessory={accessory} expression={expr} accent={spec.accent} pose={pose} />
      </g>
    </svg>
  );

  if (species === "parrot" || species === "cloud") {
    const dy = species === "parrot" ? (bob(t, pose) * size) / 240 : 0;
    const tilt = species === "parrot" ? headTilt(pose, t) : 0;
    const showOverlay = accessory !== "none" || expression !== "happy";
    return (
      <div data-testid="character" data-species={species} style={{ position: "relative", width: size, height: (size * a.h) / a.w }}>
        {species === "parrot" ? (
          <Parrot
            t={t}
            pose={pose}
            size={size}
            color={spec.color}
            accent={spec.accent}
            words={words}
            flip={flip}
            outfit={<OutfitLayer outfit={spec.outfit} color={spec.outfitColor} accent={spec.accent} body={PARROT_BODY} id="parrot" />}
          />
        ) : (
          <Buddy t={t} size={size} color={spec.color} talking={talking ?? Boolean(words?.length)} words={words} flip={flip} />
        )}
        {showOverlay && species === "parrot" && overlay(tilt, dy)}
        {showOverlay && species === "cloud" && overlay(0, Math.sin(t * (talking ? 4 : 2.2)) * (talking ? 7 : 5) * (size / 200))}
      </div>
    );
  }

  const y = (bob(t, pose) * size) / 240;
  const tilt = headTilt(pose, t);
  return (
    <div data-testid="character" data-species={species} style={{ position: "relative", width: size, height: size * 1.2 }}>
      <svg
        width={size}
        height={size * 1.2}
        viewBox="0 0 200 240"
        role="img"
        aria-label={`Nhân vật ${species}`}
        style={{ overflow: "visible", transform: `${flip ? "scaleX(-1) " : ""}translateY(${y}px)` }}
      >
        <Critter species={species} t={t} pose={pose} color={spec.color} accent={spec.accent} expression={expression} words={words} outfit={spec.outfit} outfitColor={spec.outfitColor} />
      </svg>
      {accessory !== "none" && overlay(tilt, y, "happy")}
    </div>
  );
};
