/** 8 bối cảnh thêm cho hoạt cảnh (khối màu tự vẽ, toạ độ 1080x1920, sàn y=1300). */
import { SettingArt } from "../templates/ReviewNhanh/settings";

export const FLOOR = 1300;
const R: React.FC<{ x: number; y: number; w: number; h: number; c: string; r?: number; o?: number }> = ({ x, y, w, h, c, r = 0, o = 1 }) => (
  <rect x={x} y={y} width={w} height={h} rx={r} fill={c} opacity={o} />
);

function Beach({ t }: { t: number }) {
  return (
    <>
      <rect width={1080} height={FLOOR - 140} fill="url(#sky)" />
      <R x={0} y={FLOOR - 160} w={1080} h={200} c="#3BA7D9" />
      {[0, 1, 2].map((i) => (
        <path key={i} d={`M ${-100 + ((t * 40 + i * 400) % 1300)} ${FLOOR - 110 + i * 40} q 40 -18 80 0 t 80 0`} stroke="#fff" strokeWidth={8} fill="none" opacity={0.7} />
      ))}
      <R x={0} y={FLOOR - 10} w={1080} h={640} c="#F3D9A4" />
      <ellipse cx={200} cy={FLOOR + 220} rx={70} ry={18} fill="#E2C48A" />
      <ellipse cx={860} cy={FLOOR + 320} rx={50} ry={14} fill="#E2C48A" />
      <path d="M 120 1290 q 30 -260 10 -420" stroke="#8B5E3C" strokeWidth={26} fill="none" />
      {[-50, 10, 60, 120].map((a, i) => (
        <path key={i} d={`M 130 870 q ${Math.cos((a * Math.PI) / 180) * 120} ${-40 + i * 10} ${Math.cos((a * Math.PI) / 180) * 220} ${60 + i * 20}`} stroke="#2E9E58" strokeWidth={30} fill="none" strokeLinecap="round" />
      ))}
    </>
  );
}

function Bedroom() {
  return (
    <>
      <R x={0} y={0} w={1080} h={FLOOR} c="#CFC4F2" />
      <R x={0} y={FLOOR} w={1080} h={620} c="#B9875A" />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <R key={i} x={i * 180} y={FLOOR} w={4} h={620} c="#9C6E45" />
      ))}
      <R x={640} y={260} w={320} h={360} c="#2C3E70" r={16} />
      <circle cx={860} cy={360} r={46} fill="#FFF3B0" />
      <R x={795} y={260} w={10} h={360} c="#fff" o={0.8} />
      <R x={640} y={435} w={320} h={10} c="#fff" o={0.8} />
      <R x={90} y={330} w={200} h={140} c="#F8E1A0" r={10} />
    </>
  );
}

function Gym({ accent }: { accent: string }) {
  return (
    <>
      <R x={0} y={0} w={1080} h={FLOOR} c="#D7DDE5" />
      <R x={0} y={FLOOR} w={1080} h={620} c="#3A3F47" />
      <R x={70} y={220} w={420} h={560} c="#EAF4FB" r={12} o={0.9} />
      <R x={560} y={380} w={440} h={20} c="#6B7280" />
      {[0, 1, 2, 3].map((i) => (
        <g key={i}>
          <circle cx={620 + i * 110} cy={460} r={34} fill="#1F2937" />
          <R x={590 + i * 110} y={452} w={60} h={16} c="#9CA3AF" r={8} />
        </g>
      ))}
      <R x={0} y={150} w={1080} h={30} c={accent} o={0.8} />
    </>
  );
}

function Supermarket({ color, accent }: { color: string; accent: string }) {
  return (
    <>
      <R x={0} y={0} w={1080} h={FLOOR} c="#F4F7FA" />
      <R x={0} y={FLOOR} w={1080} h={620} c="#CBD5E1" />
      {[0, 1].map((side) => (
        <g key={side}>
          {[0, 1, 2, 3].map((row) => (
            <g key={row}>
              <R x={side ? 640 : 40} y={330 + row * 210} w={400} h={18} c="#94A3B8" />
              {[0, 1, 2, 3, 4].map((i) => (
                <R key={i} x={(side ? 650 : 50) + i * 78} y={262 + row * 210} w={62} h={68} c={["#F87171", color, accent, "#60A5FA", "#FBBF24"][(i + row + side) % 5]} r={8} o={0.9} />
              ))}
            </g>
          ))}
        </g>
      ))}
      <R x={300} y={90} w={480} h={110} c={accent} r={20} />
      <text x={540} y={165} textAnchor="middle" fontSize={64} fontWeight={800} fill="#fff">SIÊU THỊ</text>
    </>
  );
}

function Rain() {
  return (
    <>
      <rect width={1080} height={FLOOR} fill="#6B7A90" />
      {[0, 1, 2].map((i) => (
        <ellipse key={i} cx={200 + i * 340} cy={180 + (i % 2) * 60} rx={220} ry={80} fill="#4B5563" opacity={0.9} />
      ))}
      {[0, 1, 2, 3, 4].map((i) => (
        <R key={i} x={i * 230} y={FLOOR - 420 - (i % 3) * 120} w={190} h={420 + (i % 3) * 120} c="#475569" />
      ))}
      <R x={0} y={FLOOR} w={1080} h={620} c="#334155" />
      <ellipse cx={300} cy={FLOOR + 160} rx={160} ry={26} fill="#64748B" opacity={0.7} />
      <ellipse cx={820} cy={FLOOR + 300} rx={120} ry={20} fill="#64748B" opacity={0.7} />
    </>
  );
}

function Night({ t }: { t: number }) {
  return (
    <>
      <rect width={1080} height={FLOOR} fill="#14193A" />
      <circle cx={820} cy={300} r={100} fill="#FFF6C9" />
      <circle cx={860} cy={280} r={90} fill="#14193A" />
      {Array.from({ length: 22 }).map((_, i) => (
        <circle key={i} cx={(i * 197) % 1080} cy={80 + ((i * 131) % 700)} r={4 + (i % 3)} fill="#fff" opacity={0.4 + 0.6 * Math.abs(Math.sin(t * 2 + i))} />
      ))}
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <g key={i}>
          <R x={i * 185} y={FLOOR - 300 - (i % 3) * 140} w={170} h={300 + (i % 3) * 140} c="#0B1026" />
          {[0, 1, 2].map((w) => (
            <R key={w} x={i * 185 + 30 + w * 45} y={FLOOR - 250 - (i % 3) * 100} w={24} h={30} c="#FCD34D" o={(i + w) % 2 ? 0.8 : 0.15} />
          ))}
        </g>
      ))}
      <R x={0} y={FLOOR} w={1080} h={620} c="#1E293B" />
    </>
  );
}

function Bathroom() {
  return (
    <>
      <R x={0} y={0} w={1080} h={FLOOR} c="#DFF3F7" />
      {Array.from({ length: 9 }).map((_, i) => (
        <R key={i} x={i * 120} y={0} w={3} h={FLOOR} c="#B8DDE6" />
      ))}
      {Array.from({ length: 11 }).map((_, i) => (
        <R key={i} x={0} y={i * 120} w={1080} h={3} c="#B8DDE6" />
      ))}
      <R x={0} y={FLOOR} w={1080} h={620} c="#9FC9D3" />
      <R x={140} y={FLOOR - 300} w={800} h={300} c="#FFFFFF" r={60} />
      <R x={140} y={FLOOR - 300} w={800} h={40} c="#E5F4F8" r={20} />
      <R x={820} y={FLOOR - 460} w={20} h={170} c="#94A3B8" />
      <R x={760} y={FLOOR - 470} w={80} h={20} c="#94A3B8" r={10} />
    </>
  );
}

function Street() {
  return (
    <>
      <rect width={1080} height={FLOOR - 200} fill="url(#sky)" />
      {[0, 1, 2, 3].map((i) => (
        <g key={i}>
          <R x={i * 280 - 20} y={FLOOR - 720 + (i % 2) * 160} w={260} h={720 - (i % 2) * 160} c={["#F59E0B", "#60A5FA", "#F472B6", "#34D399"][i]} o={0.85} />
          {[0, 1, 2, 3].map((r) =>
            [0, 1].map((c) => <R key={`${r}-${c}`} x={i * 280 + 30 + c * 100} y={FLOOR - 650 + (i % 2) * 160 + r * 110} w={60} h={70} c="#fff" o={0.75} />),
          )}
        </g>
      ))}
      <R x={0} y={FLOOR - 20} w={1080} h={60} c="#D1D5DB" />
      <R x={0} y={FLOOR + 40} w={1080} h={600} c="#4B5563" />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <R key={i} x={i * 190 + 20} y={FLOOR + 260} w={120} h={22} c="#F9FAFB" />
      ))}
    </>
  );
}

/** Vẽ bối cảnh hoạt cảnh: 7 bối cảnh gốc + 8 bối cảnh mới. */
export function StageArt({ stage, color, accent, t }: { stage: string; color: string; accent: string; t: number }) {
  switch (stage) {
    case "beach":
      return <Beach t={t} />;
    case "bedroom":
      return <Bedroom />;
    case "gym":
      return <Gym accent={accent} />;
    case "supermarket":
      return <Supermarket color={color} accent={accent} />;
    case "rain":
      return <Rain />;
    case "night":
      return <Night t={t} />;
    case "bathroom":
      return <Bathroom />;
    case "street":
      return <Street />;
    default:
      return <SettingArt setting={stage} color={color} accent={accent} t={t} />;
  }
}
