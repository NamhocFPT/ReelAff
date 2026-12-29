/** Hiệu ứng nhỏ quanh nhân vật: tia nắng, Zzz, mồ hôi, lấp lánh, hơi nóng, dấu hỏi, pháo giấy, mưa, nốt nhạc, bong bóng, xu. */
import type { Particles } from "./catalog";

const COLORS = ["#F87171", "#FBBF24", "#34D399", "#60A5FA", "#A78BFA", "#F472B6"];

export const ParticleLayer: React.FC<{ kind: Particles; t: number; head: { x: number; y: number }; accent: string }> = ({ kind, t, head, accent }) => {
  const { x, y } = head;
  switch (kind) {
    case "sun_rays":
      return (
        <g opacity={0.35}>
          {Array.from({ length: 6 }).map((_, i) => (
            <polygon key={i} points={`850,260 ${200 + i * 140},1300 ${260 + i * 140},1300`} fill="#FFF3B0" opacity={0.4 + 0.3 * Math.sin(t * 2 + i)} />
          ))}
        </g>
      );
    case "zzz":
      return (
        <g>
          {[0, 1, 2].map((i) => {
            const p = (t * 0.6 + i / 3) % 1;
            return (
              <text key={i} x={x + 40 + p * 120} y={y - 40 - p * 220} fontSize={60 + i * 18} fontWeight={900} fill="#FFFFFF" opacity={1 - p} stroke="#6366F1" strokeWidth={4}>
                Z
              </text>
            );
          })}
        </g>
      );
    case "sweat":
      return (
        <g>
          {[0, 1].map((i) => {
            const p = (t * 1.2 + i * 0.5) % 1;
            return <path key={i} d={`M ${x + (i ? 110 : -110)} ${y - 40 + p * 90} q 14 24 0 34 q -14 -10 0 -34 Z`} fill="#7DD3FC" opacity={1 - p} />;
          })}
        </g>
      );
    case "sparkles":
      return (
        <g>
          {Array.from({ length: 5 }).map((_, i) => {
            const s = Math.abs(Math.sin(t * 3 + i * 1.3));
            const cx = x + Math.cos(i * 1.26) * 260;
            const cy = y + Math.sin(i * 1.26) * 200 + 80;
            return <path key={i} d={`M ${cx} ${cy - 30 * s} L ${cx + 8 * s} ${cy} L ${cx} ${cy + 30 * s} L ${cx - 8 * s} ${cy} Z`} fill="#FFF7AE" />;
          })}
        </g>
      );
    case "steam":
      return (
        <g>
          {[0, 1, 2].map((i) => {
            const p = (t * 0.7 + i / 3) % 1;
            return <path key={i} d={`M ${640 + i * 50} ${1120 - p * 200} q 20 -30 0 -60 q -20 -30 0 -60`} stroke="#FFFFFF" strokeWidth={10} fill="none" opacity={0.8 * (1 - p)} strokeLinecap="round" />;
          })}
        </g>
      );
    case "question":
      // Ngang tầm đầu, bên cạnh — không bay lên vùng chữ phía trên
      return (
        <text data-testid="mark-question" x={x + 150} y={y + 60 + Math.sin(t * 3) * 10} fontSize={150} fontWeight={900} fill={accent} stroke="#FFFFFF" strokeWidth={6}>
          ?
        </text>
      );
    case "confetti":
      return (
        <g>
          {Array.from({ length: 26 }).map((_, i) => {
            const fall = (t * 300 + i * 137) % 1500;
            return <rect key={i} x={(i * 83) % 1080} y={fall - 100} width={22} height={34} fill={COLORS[i % COLORS.length]} transform={`rotate(${t * 200 + i * 40} ${(i * 83) % 1080} ${fall - 100})`} />;
          })}
        </g>
      );
    case "rain":
      return (
        <g opacity={0.7}>
          {Array.from({ length: 40 }).map((_, i) => {
            const yy = (t * 1400 + i * 211) % 1500;
            const xx = (i * 97) % 1100;
            return <line key={i} x1={xx} y1={yy} x2={xx - 18} y2={yy + 60} stroke="#BFDBFE" strokeWidth={5} strokeLinecap="round" />;
          })}
        </g>
      );
    case "notes":
      return (
        <g>
          {[0, 1, 2].map((i) => {
            const p = (t * 0.5 + i / 3) % 1;
            return (
              <text key={i} x={x - 160 + i * 150} y={y - p * 240} fontSize={80} fill={COLORS[i]} opacity={1 - p}>
                ♪
              </text>
            );
          })}
        </g>
      );
    case "bubbles":
      return (
        <g>
          {Array.from({ length: 10 }).map((_, i) => {
            const p = (t * 0.4 + i / 10) % 1;
            return <circle key={i} cx={240 + ((i * 71) % 600)} cy={1100 - p * 700} r={18 + (i % 4) * 10} fill="none" stroke="#FFFFFF" strokeWidth={5} opacity={1 - p} />;
          })}
        </g>
      );
    case "coins":
      return (
        <g>
          {Array.from({ length: 8 }).map((_, i) => {
            const yy = (t * 500 + i * 190) % 1400;
            return <ellipse key={i} cx={100 + ((i * 131) % 880)} cy={yy - 100} rx={30} ry={30 * Math.abs(Math.cos(t * 4 + i))} fill="#FBBF24" stroke="#B45309" strokeWidth={4} />;
          })}
        </g>
      );
    default:
      return null;
  }
};
