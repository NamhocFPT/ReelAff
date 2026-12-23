import { blink, darken, lighten, mouthOpen, type TimedWord } from "./pose";

export interface BuddyProps {
  /** Thời điểm hiện tại (giây) trong cảnh. */
  t: number;
  size: number;
  color?: string;
  /** Đang nói: mỏ/miệng mấp máy theo từ, nhún mạnh hơn. */
  words?: TimedWord[] | null;
  talking?: boolean;
  flip?: boolean;
}

const INK = "#1B1B1F";

/**
 * Bạn diễn "Mây": nhân vật tròn như đám mây nhỏ, tự vẽ bằng SVG (không dùng hình có sẵn).
 * Thân tròn + 2 cụm bông, mắt, má hồng, miệng mấp máy khi nói, tay ngắn vẫy nhẹ.
 */
export const Buddy: React.FC<BuddyProps> = ({ t, size, color = "#7CC6FE", words, talking = false, flip = false }) => {
  const shade = darken(color, 0.12);
  const light = lighten(color, 0.45);
  const eye = blink(t, 1.3);
  const mouth = talking ? mouthOpen(words ?? undefined, t, "idle") : 0;
  const y = Math.sin(t * (talking ? 4 : 2.2)) * (talking ? 7 : 5);
  const arm = Math.sin(t * 5) * (talking ? 22 : 8);
  return (
    <svg data-testid="buddy" width={size} height={size} viewBox="0 0 200 200" style={{ overflow: "visible", transform: flip ? "scaleX(-1)" : undefined }}>
      <ellipse cx={100} cy={192} rx={58} ry={8} fill="rgba(0,0,0,0.25)" />
      <g transform={`translate(0 ${y})`}>
        <g transform={`rotate(${-20 - arm} 46 126)`}>
          <ellipse cx={34} cy={130} rx={14} ry={22} fill={shade} stroke={INK} strokeWidth={3} />
        </g>
        <g transform={`rotate(${20 + arm} 154 126)`}>
          <ellipse cx={166} cy={130} rx={14} ry={22} fill={shade} stroke={INK} strokeWidth={3} />
        </g>
        <circle cx={70} cy={70} r={30} fill={color} stroke={INK} strokeWidth={3} />
        <circle cx={128} cy={64} r={34} fill={color} stroke={INK} strokeWidth={3} />
        <ellipse cx={100} cy={122} rx={66} ry={64} fill={color} stroke={INK} strokeWidth={3} />
        <ellipse cx={100} cy={140} rx={42} ry={30} fill={light} />
        <ellipse cx={78} cy={108} rx={9} ry={11 * (1 - eye) + 1} fill={INK} />
        <ellipse cx={122} cy={108} rx={9} ry={11 * (1 - eye) + 1} fill={INK} />
        <circle cx={81} cy={104} r={3} fill="#fff" opacity={1 - eye} />
        <circle cx={125} cy={104} r={3} fill="#fff" opacity={1 - eye} />
        <ellipse cx={64} cy={128} rx={10} ry={6} fill="#FF8FA3" opacity={0.7} />
        <ellipse cx={136} cy={128} rx={10} ry={6} fill="#FF8FA3" opacity={0.7} />
        {mouth > 0.05 ? (
          <ellipse cx={100} cy={134} rx={12} ry={4 + mouth * 10} fill={INK} />
        ) : (
          <path d="M 88 130 Q 100 142 112 130" stroke={INK} strokeWidth={4} fill="none" strokeLinecap="round" />
        )}
      </g>
    </svg>
  );
};
