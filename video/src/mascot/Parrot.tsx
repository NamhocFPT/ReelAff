import { blink, bob, darken, lighten, mouthOpen, type Pose, type TimedWord, wingAngles } from "./pose";

export interface ParrotProps {
  /** Thời điểm hiện tại (giây) trong cảnh. */
  t: number;
  pose?: Pose;
  size: number;
  color?: string;
  accent?: string;
  /** Mốc từ của lời đọc (tương đối trong cảnh) để mỏ mấp máy theo giọng. */
  words?: TimedWord[] | null;
  /** Nhìn sang trái (lật ngang). */
  flip?: boolean;
  /** Trang phục vẽ giữa thân và cánh trước. */
  outfit?: React.ReactNode;
}

const BEAK = "#FF9F1C";
const BEAK_DARK = "#D9780A";
const INK = "#1B1B1F";

/**
 * Linh vật "Vẹt": nhân vật 2D tự vẽ bằng SVG (không dùng hình có sẵn).
 * Các phần tách lớp (đuôi, thân, cánh, đầu, mắt, mỏ, mào) để cử động riêng.
 */
export const Parrot: React.FC<ParrotProps> = ({
  t,
  pose = "idle",
  size,
  color = "#FAD85D",
  accent = "#2BB673",
  words,
  flip = false,
  outfit,
}) => {
  const wings = wingAngles(pose, t);
  const eyeClose = blink(t);
  const mouth = mouthOpen(words ?? undefined, t, pose);
  const y = bob(t, pose);
  const belly = lighten(color, 0.55);
  const shade = darken(color, 0.12);
  const headTilt = pose === "thinking" ? -10 : pose === "surprised" ? 0 : Math.sin(t * 1.7) * 3;
  const eyeR = pose === "surprised" ? 13 : 11;
  const look = pose === "point_left" ? -3 : pose === "point_right" ? 3 : pose === "thinking" ? 2 : 0;
  const lookY = pose === "thinking" ? -3 : pose === "point_down" ? 3 : 0;
  const crestLift = pose === "surprised" ? -12 : 0;

  const wing = (side: "left" | "right") => {
    const angle = side === "left" ? -wings.left : wings.right;
    const sx = side === "left" ? 58 : 142;
    const dir = side === "left" ? -1 : 1;
    return (
      <g transform={`rotate(${angle} ${sx} 128)`} data-part={`wing-${side}`}>
        <path
          d={`M ${sx} 118 C ${sx + dir * 34} 126 ${sx + dir * 40} 168 ${sx + dir * 18} 196 C ${sx + dir * 6} 184 ${sx - dir * 4} 150 ${sx} 118 Z`}
          fill={shade}
          stroke={INK}
          strokeWidth={3}
          strokeLinejoin="round"
        />
        <path d={`M ${sx + dir * 10} 150 Q ${sx + dir * 22} 168 ${sx + dir * 16} 186`} stroke={accent} strokeWidth={5} fill="none" strokeLinecap="round" />
      </g>
    );
  };

  return (
    <svg
      width={size}
      height={size * 1.2}
      viewBox="0 0 200 240"
      role="img"
      aria-label="Linh vật vẹt"
      style={{ overflow: "visible", transform: `${flip ? "scaleX(-1) " : ""}translateY(${(y * size) / 240}px)` }}
    >
      {/* Đuôi */}
      <g data-part="tail" transform={`rotate(${Math.sin(t * 3) * 4} 100 190)`}>
        <path d="M 86 186 L 70 236 L 92 222 L 100 238 L 108 222 L 130 236 L 114 186 Z" fill={accent} stroke={INK} strokeWidth={3} strokeLinejoin="round" />
      </g>
      {/* Chân */}
      <g data-part="feet" fill={BEAK} stroke={INK} strokeWidth={3}>
        <path d="M 82 200 l -6 14 h 16 z" />
        <path d="M 118 200 l -6 14 h 16 z" />
      </g>
      {/* Cánh sau (bên trái) */}
      {wing("left")}
      {/* Thân */}
      <g data-part="body">
        <ellipse cx={100} cy={150} rx={50} ry={58} fill={color} stroke={INK} strokeWidth={3} />
        <ellipse cx={100} cy={162} rx={32} ry={38} fill={belly} />
      </g>
      {outfit}
      {/* Cánh trước (bên phải) */}
      {wing("right")}
      {/* Đầu */}
      <g data-part="head" transform={`rotate(${headTilt} 100 100)`}>
        <g data-part="crest" transform={`translate(0 ${crestLift})`}>
          <path d="M 92 42 C 84 18 96 8 102 4 C 100 18 104 30 104 42 Z" fill={accent} stroke={INK} strokeWidth={3} strokeLinejoin="round" />
          <path d="M 104 44 C 108 22 122 16 130 16 C 122 26 118 36 114 48 Z" fill={accent} stroke={INK} strokeWidth={3} strokeLinejoin="round" />
        </g>
        <circle cx={100} cy={82} r={44} fill={color} stroke={INK} strokeWidth={3} />
        {/* Má */}
        <circle cx={70} cy={98} r={8} fill="#FF8FA3" opacity={0.7} />
        <circle cx={130} cy={98} r={8} fill="#FF8FA3" opacity={0.7} />
        {/* Mắt */}
        {[80, 120].map((cx) => (
          <g key={cx} data-part="eye" transform={`translate(${cx} 76) scale(1 ${1 - eyeClose * 0.92})`}>
            <circle r={eyeR + 4} fill="#fff" stroke={INK} strokeWidth={2.5} />
            <circle cx={look} cy={lookY} r={eyeR * 0.6} fill={INK} />
            <circle cx={look + 2.5} cy={lookY - 3} r={2.4} fill="#fff" />
          </g>
        ))}
        {/* Mỏ: hàm dưới xoay theo độ mở */}
        <g data-part="beak">
          <g transform={`rotate(${mouth * 22} 100 100)`} data-part="beak-lower">
            <path d="M 88 102 Q 100 124 112 102 Z" fill={BEAK_DARK} stroke={INK} strokeWidth={3} strokeLinejoin="round" />
          </g>
          <path d="M 84 96 C 86 84 114 84 116 96 C 114 108 104 116 100 120 C 96 114 86 106 84 96 Z" fill={BEAK} stroke={INK} strokeWidth={3} strokeLinejoin="round" />
        </g>
      </g>
      {pose === "thinking" && (
        <g data-part="thought" opacity={0.9}>
          <circle cx={160} cy={40} r={6} fill="#fff" stroke={INK} strokeWidth={2} />
          <circle cx={174} cy={22} r={9} fill="#fff" stroke={INK} strokeWidth={2} />
        </g>
      )}
    </svg>
  );
};
