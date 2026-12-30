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

function Palace({ accent }: { accent: string }) {
  return (
    <>
      <R x={0} y={0} w={1080} h={FLOOR} c="#7A2E2E" />
      {[90, 330, 750, 990].map((x) => (
        <g key={x}>
          <R x={x - 40} y={180} w={80} h={FLOOR - 180} c="#E9C46A" />
          <R x={x - 60} y={160} w={120} h={40} c="#D4A73C" r={6} />
          <R x={x - 60} y={FLOOR - 40} w={120} h={40} c="#D4A73C" r={6} />
        </g>
      ))}
      <path d="M 380 120 Q 540 40 700 120 L 700 170 L 380 170 Z" fill="#E9C46A" />
      <R x={0} y={FLOOR} w={1080} h={620} c="#5B1F1F" />
      <path d={`M 440 ${FLOOR} L 640 ${FLOOR} L 760 1920 L 320 1920 Z`} fill="#B91C1C" />
      <R x={0} y={90} w={1080} h={24} c={accent} o={0.5} />
    </>
  );
}

function Courtroom() {
  return (
    <>
      <R x={0} y={0} w={1080} h={FLOOR} c="#E8DCC8" />
      {[0, 1, 2, 3, 4, 5, 6].map((i) => (
        <R key={i} x={i * 160 + 20} y={140} w={120} h={FLOOR - 520} c="#D9C7A7" r={8} />
      ))}
      <R x={0} y={FLOOR - 380} w={1080} h={380} c="#8B5A2B" />
      <R x={220} y={FLOOR - 560} w={640} h={220} c="#6B4423" r={10} />
      <R x={200} y={FLOOR - 580} w={680} h={40} c="#9C6A3A" r={8} />
      <circle cx={540} cy={260} r={70} fill="#C9A227" />
      <circle cx={540} cy={260} r={48} fill="#E8DCC8" />
      <R x={0} y={FLOOR} w={1080} h={620} c="#5C3B1E" />
    </>
  );
}

/** Ruộng lúa: trời, đồi xa, bờ ruộng, các khóm lúa đung đưa (lúa chín vàng ở xa, xanh ở gần). */
function RiceField({ t }: { t: number }) {
  return (
    <>
      <rect width={1080} height={FLOOR - 300} fill="url(#sky)" />
      <path d={`M 0 ${FLOOR - 330} Q 220 ${FLOOR - 470} 460 ${FLOOR - 340} T 1080 ${FLOOR - 360} L 1080 ${FLOOR - 260} L 0 ${FLOOR - 260} Z`} fill="#7FB77E" />
      <R x={0} y={FLOOR - 300} w={1080} h={300} c="#E9C45A" />
      {Array.from({ length: 7 }).map((_, row) =>
        Array.from({ length: 12 }).map((__, i) => {
          const y = FLOOR - 280 + row * 42;
          const x = i * 96 + (row % 2) * 48 - 20;
          const sway = Math.sin(t * 1.6 + i * 0.7 + row) * (3 + row);
          return <path key={`${row}-${i}`} d={`M ${x} ${y} q ${sway} -${16 + row * 3} ${sway * 1.6} -${28 + row * 4} M ${x + 8} ${y} q ${sway} -${14 + row * 3} ${sway * 1.4 + 10} -${24 + row * 4}`} stroke={row < 3 ? "#C99A2E" : "#B88A1E"} strokeWidth={5 + row} fill="none" strokeLinecap="round" />;
        }),
      )}
      <R x={0} y={FLOOR - 10} w={1080} h={640} c="#7CA65A" />
      <path d={`M 0 ${FLOOR + 30} L 1080 ${FLOOR - 10} L 1080 ${FLOOR + 60} L 0 ${FLOOR + 100} Z`} fill="#A07A4A" />
      {Array.from({ length: 9 }).map((_, i) => (
        <path key={i} d={`M ${i * 130 + 20} ${FLOOR + 260 + (i % 2) * 90} q ${6 + Math.sin(t * 2 + i) * 6} -50 ${14} -90 M ${i * 130 + 34} ${FLOOR + 260 + (i % 2) * 90} q 14 -40 30 -76`} stroke="#3F7D3A" strokeWidth={10} fill="none" strokeLinecap="round" />
      ))}
    </>
  );
}

/** Làng quê: luỹ tre, mái nhà, giếng, sân đất. */
function Village({ t }: { t: number }) {
  return (
    <>
      <rect width={1080} height={FLOOR} fill="url(#sky)" />
      {Array.from({ length: 11 }).map((_, i) => {
        const x = i * 100 + (i % 2) * 30 - 20;
        const top = FLOOR - 760 + (i % 3) * 60;
        const sway = Math.sin(t * 0.8 + i) * 14;
        return (
          <g key={i}>
            <path d={`M ${x} ${FLOOR - 260} Q ${x + sway * 0.4} ${(FLOOR - 260 + top) / 2} ${x + sway} ${top}`} stroke="#6B9E4A" strokeWidth={12} fill="none" strokeLinecap="round" />
            {[0.25, 0.5, 0.75].map((k) => (
              <ellipse key={k} cx={x + sway * k * k} cy={FLOOR - 260 - (FLOOR - 260 - top) * k} rx={9} ry={3} fill="#4E7A35" />
            ))}
            {[-1, 1, -1, 1].map((d, j) => (
              <ellipse key={j} cx={x + sway + d * 34} cy={top + 30 + j * 36} rx={38} ry={9} fill="#3F7D3A" transform={`rotate(${d * 25} ${x + sway + d * 34} ${top + 30 + j * 36})`} />
            ))}
          </g>
        );
      })}
      {[150, 700].map((x, i) => (
        <g key={x}>
          <R x={x} y={FLOOR - 330} w={260} h={250} c={i ? "#E8D7B0" : "#EADFC4"} />
          <path d={`M ${x - 50} ${FLOOR - 320} L ${x + 130} ${FLOOR - 470} L ${x + 310} ${FLOOR - 320} Z`} fill="#B98A4A" />
          <R x={x + 100} y={FLOOR - 230} w={70} h={150} c="#7A5230" r={6} />
        </g>
      ))}
      <R x={0} y={FLOOR - 80} w={1080} h={700} c="#C9A46A" />
      <ellipse cx={560} cy={FLOOR - 40} rx={90} ry={26} fill="#8B8B8B" />
      <R x={470} y={FLOOR - 120} w={180} h={80} c="#9CA3AF" r={10} />
      <R x={0} y={FLOOR + 160} w={1080} h={20} c="#B38E55" o={0.6} />
    </>
  );
}

/** Bảo tàng: tường, khung tranh, bục trưng bày có lồng kính. */
function Museum({ accent }: { accent: string }) {
  return (
    <>
      <R x={0} y={0} w={1080} h={FLOOR} c="#EFE7DA" />
      <R x={0} y={FLOOR - 120} w={1080} h={120} c="#DCCFBA" />
      {[120, 450, 780].map((x, i) => (
        <g key={x}>
          <R x={x} y={240} w={200} h={260} c="#8B6B3E" r={6} />
          <R x={x + 16} y={256} w={168} h={228} c={["#9CC5A1", "#E8B07A", "#9FB8D9"][i]} />
          <R x={x + 70} y={520} w={60} h={10} c="#8B6B3E" />
        </g>
      ))}
      <R x={60} y={FLOOR - 300} w={180} h={300} c="#F8F4EC" r={6} />
      <R x={60} y={FLOOR - 470} w={180} h={170} c="#CFE8F5" o={0.55} r={6} />
      <ellipse cx={150} cy={FLOOR - 340} rx={36} ry={46} fill="#B5651D" />
      <R x={0} y={FLOOR} w={1080} h={620} c="#9C8566" />
      {[0, 1, 2, 3, 4, 5, 6].map((i) => (
        <R key={i} x={i * 160} y={FLOOR} w={6} h={620} c="#8A7455" />
      ))}
      <R x={0} y={90} w={1080} h={18} c={accent} o={0.4} />
    </>
  );
}

/** Lò rèn / xưởng: tường tối, lò lửa bập bùng, dụng cụ treo tường. */
function Workshop({ t }: { t: number }) {
  const glow = 0.6 + Math.sin(t * 7) * 0.15;
  return (
    <>
      <R x={0} y={0} w={1080} h={FLOOR} c="#4A3B32" />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <R key={i} x={0} y={i * 220 + 60} w={1080} h={6} c="#3A2E27" />
      ))}
      <R x={700} y={FLOOR - 520} w={300} h={520} c="#6B5A4E" r={10} />
      <R x={740} y={FLOOR - 300} w={220} h={160} c="#2A1F1A" r={80} />
      <ellipse cx={850} cy={FLOOR - 200} rx={90} ry={60} fill="#F97316" opacity={glow} />
      <ellipse cx={850} cy={FLOOR - 200} rx={50} ry={34} fill="#FDE047" opacity={glow} />
      {[120, 210, 300].map((x, i) => (
        <g key={x}>
          <R x={x} y={300} w={14} h={200 + i * 30} c="#A8A29E" />
          <R x={x - 20} y={290} w={54} h={30} c="#78716C" r={6} />
        </g>
      ))}
      <R x={0} y={FLOOR} w={1080} h={620} c="#2E2520" />
    </>
  );
}

/** Bệnh viện: tường xanh nhạt, chữ thập, rèm phòng khám, máy đo nhịp tim có đường nhịp chạy. */
function Hospital({ t }: { t: number }) {
  const beat = (t * 160) % 260;
  return (
    <>
      <R x={0} y={0} w={1080} h={FLOOR} c="#E3F1F0" />
      <R x={0} y={FLOOR - 160} w={1080} h={160} c="#CFE6E4" />
      <R x={440} y={130} w={200} h={200} c="#FFFFFF" r={24} />
      <R x={510} y={160} w={60} h={140} c="#EF4444" r={8} />
      <R x={470} y={200} w={140} h={60} c="#EF4444" r={8} />
      <R x={60} y={200} w={300} h={700} c="#A7D8D3" r={10} />
      {[0, 1, 2, 3, 4].map((i) => (
        <R key={i} x={70 + i * 58} y={210} w={8} h={680} c="#8CC5BF" />
      ))}
      <R x={60} y={190} w={300} h={16} c="#94A3B8" r={8} />
      <R x={740} y={360} w={260} h={190} c="#1F2937" r={18} />
      <R x={756} y={376} w={228} h={158} c="#0F172A" r={10} />
      <path d={`M 760 460 L ${760 + Math.min(beat, 60)} 460 L ${760 + Math.min(beat, 80)} 410 L ${760 + Math.min(beat, 100)} 500 L ${760 + Math.min(beat, 120)} 460 L ${760 + Math.min(beat, 224)} 460`} stroke="#22C55E" strokeWidth={6} fill="none" />
      <R x={862} y={550} w={10} h={FLOOR - 550} c="#94A3B8" />
      <R x={0} y={FLOOR} w={1080} h={620} c="#D8E2E8" />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <R key={i} x={i * 180} y={FLOOR} w={4} h={620} c="#C2CED6" />
      ))}
    </>
  );
}

/** Phòng thí nghiệm: kệ lọ hoá chất nhiều màu, bàn thí nghiệm, bảng công thức. */
function Lab({ t }: { t: number }) {
  return (
    <>
      <R x={0} y={0} w={1080} h={FLOOR} c="#E8EEF7" />
      <R x={80} y={160} w={420} h={260} c="#1E3A5F" r={10} />
      <path d="M 120 240 q 40 -40 80 0 t 80 0 M 120 320 L 300 320 M 320 230 L 460 230 M 330 300 L 450 360" stroke="#F8FAFC" strokeWidth={6} fill="none" opacity={0.8} />
      {[0, 1].map((row) => (
        <g key={row}>
          <R x={600} y={260 + row * 220} w={400} h={16} c="#94A3B8" />
          {[0, 1, 2, 3, 4].map((i) => {
            const h = 70 + ((i + row) % 3) * 30;
            return (
              <g key={i}>
                <R x={620 + i * 76} y={260 + row * 220 - h} w={46} h={h} c="#FFFFFF" r={8} o={0.85} />
                <R x={620 + i * 76} y={260 + row * 220 - h * 0.55} w={46} h={h * 0.55} c={["#22C55E", "#3B82F6", "#F59E0B", "#EC4899", "#8B5CF6"][(i + row * 2) % 5]} r={8} o={0.75 + Math.sin(t * 2 + i) * 0.1} />
              </g>
            );
          })}
        </g>
      ))}
      <R x={0} y={FLOOR - 300} w={1080} h={40} c="#475569" />
      <R x={0} y={FLOOR - 260} w={1080} h={260} c="#CBD5E1" />
      <R x={0} y={FLOOR} w={1080} h={620} c="#F1F5F9" />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <R key={i} x={i * 180} y={FLOOR} w={4} h={620} c="#E2E8F0" />
      ))}
    </>
  );
}

/** Ngân hàng: quầy giao dịch có kính, bảng tỉ giá chạy số, cột đá. */
function Bank({ t, accent }: { t: number; accent: string }) {
  return (
    <>
      <R x={0} y={0} w={1080} h={FLOOR} c="#EEF2F6" />
      {[60, 960].map((x) => (
        <g key={x}>
          <R x={x - 30} y={140} w={60} h={FLOOR - 140} c="#D7DEE7" />
          <R x={x - 44} y={130} w={88} h={24} c="#C3CCD8" r={4} />
        </g>
      ))}
      <R x={180} y={150} w={720} h={170} c="#1E293B" r={14} />
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <R x={210} y={178 + i * 46} w={260} h={28} c="#334155" r={6} />
          <R x={620} y={178 + i * 46} w={250} h={28} c={i === Math.floor(t) % 3 ? "#22C55E" : "#334155"} r={6} o={0.9} />
        </g>
      ))}
      <R x={140} y={FLOOR - 420} w={800} h={260} c="#DCEBF7" o={0.6} r={10} />
      {[0, 1, 2, 3].map((i) => (
        <R key={i} x={140 + i * 200} y={FLOOR - 420} w={8} h={260} c="#94A3B8" />
      ))}
      <R x={100} y={FLOOR - 170} w={880} h={170} c="#8B6B4A" r={8} />
      <R x={100} y={FLOOR - 186} w={880} h={24} c="#A3825E" r={8} />
      <R x={0} y={FLOOR} w={1080} h={620} c="#CBD5E1" />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <R key={i} x={i * 180} y={FLOOR} w={180} h={620} c={i % 2 ? "#D5DEE8" : "#C2CDD9"} />
      ))}
      <R x={0} y={96} w={1080} h={16} c={accent} o={0.45} />
    </>
  );
}

/** Chợ: mái bạt sọc, sạp rau quả, thúng, đèn treo. */
function Market({ t }: { t: number }) {
  return (
    <>
      <rect width={1080} height={FLOOR} fill="url(#sky)" />
      {[0, 1].map((side) => {
        const x = side ? 600 : 40;
        return (
          <g key={side}>
            {Array.from({ length: 6 }).map((_, i) => (
              <path key={i} d={`M ${x + i * 72} 300 L ${x + i * 72 + 72} 300 L ${x + i * 72 + 72} 360 Q ${x + i * 72 + 36} ${392 + Math.sin(t * 2 + i) * 4} ${x + i * 72} 360 Z`} fill={i % 2 ? "#FFFFFF" : side ? "#EF4444" : "#2563EB"} />
            ))}
            <R x={x + 10} y={360} w={12} h={FLOOR - 520} c="#78350F" />
            <R x={x + 410} y={360} w={12} h={FLOOR - 520} c="#78350F" />
            <R x={x} y={FLOOR - 240} w={432} h={90} c="#A16207" r={8} />
            {Array.from({ length: 7 }).map((__, i) => (
              <circle key={i} cx={x + 40 + i * 58} cy={FLOOR - 252} r={26} fill={["#F97316", "#22C55E", "#EF4444", "#FACC15", "#84CC16", "#F97316", "#EF4444"][(i + side * 3) % 7]} />
            ))}
          </g>
        );
      })}
      <R x={0} y={FLOOR - 150} w={1080} h={150} c="#D6C3A1" />
      <R x={0} y={FLOOR} w={1080} h={620} c="#B9A27C" />
      {[180, 900].map((x) => (
        <ellipse key={x} cx={x} cy={FLOOR + 120} rx={90} ry={30} fill="#8B6B3E" />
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
    case "palace":
      return <Palace accent={accent} />;
    case "courtroom":
      return <Courtroom />;
    case "rice_field":
      return <RiceField t={t} />;
    case "village":
      return <Village t={t} />;
    case "museum":
      return <Museum accent={accent} />;
    case "workshop":
      return <Workshop t={t} />;
    case "hospital":
      return <Hospital t={t} />;
    case "lab":
      return <Lab t={t} />;
    case "bank":
      return <Bank t={t} accent={accent} />;
    case "market":
      return <Market t={t} />;
    default:
      return <SettingArt setting={stage} color={color} accent={accent} t={t} />;
  }
}
