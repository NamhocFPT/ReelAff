import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";

import type { Setting } from "./schema";

/**
 * Bối cảnh vẽ bằng code (khối màu đơn giản, không dùng ảnh có sẵn): phòng khách, bếp,
 * văn phòng, ngoài trời, lớp học, cửa hàng, studio màu thương hiệu.
 * Vẽ trên khung 1080x1920 rồi co giãn theo tỉ lệ khung hình.
 */
export const SETTING_LABEL: Record<Setting, string> = {
  studio: "Studio màu thương hiệu",
  living_room: "Phòng khách",
  kitchen: "Bếp",
  office: "Văn phòng",
  outdoor: "Ngoài trời",
  classroom: "Lớp học",
  shop: "Cửa hàng",
};

const Box: React.FC<{ x: number; y: number; w: number; h: number; c: string; r?: number; o?: number }> = ({ x, y, w, h, c, r = 0, o = 1 }) => (
  <rect x={x} y={y} width={w} height={h} rx={r} fill={c} opacity={o} />
);

const FLOOR = 1300;

function Studio({ color, accent, t }: { color: string; accent: string; t: number }) {
  return (
    <>
      <rect width={1080} height={1920} fill="url(#studio)" />
      {[0, 1, 2, 3, 4].map((i) => (
        <circle key={i} cx={150 + i * 200} cy={300 + Math.sin(t * 0.8 + i) * 30} r={60 + (i % 2) * 40} fill={i % 2 ? color : accent} opacity={0.18} />
      ))}
      <ellipse cx={540} cy={FLOOR + 120} rx={460} ry={70} fill="#000" opacity={0.18} />
    </>
  );
}

function LivingRoom({ color }: { color: string }) {
  return (
    <>
      <Box x={0} y={0} w={1080} h={FLOOR} c="#F3E3C9" />
      <Box x={0} y={FLOOR} w={1080} h={620} c="#B9875A" />
      <Box x={120} y={260} w={330} h={300} c="#9FD3F2" r={12} />
      <Box x={120} y={400} w={330} h={10} c="#fff" />
      <Box x={280} y={260} w={10} h={300} c="#fff" />
      <Box x={640} y={300} w={300} h={210} c="#6B4F3A" r={8} />
      <Box x={660} y={320} w={260} h={170} c={color} r={6} o={0.7} />
      <Box x={110} y={FLOOR - 230} w={860} h={180} c="#D9645B" r={60} />
      <Box x={150} y={FLOOR - 320} w={780} h={140} c="#E77F75" r={50} />
      <Box x={880} y={FLOOR - 420} w={40} h={240} c="#4F8A3D" r={20} />
      <circle cx={900} cy={FLOOR - 450} r={70} fill="#5FAF4E" />
    </>
  );
}

function Kitchen({ color }: { color: string }) {
  return (
    <>
      <Box x={0} y={0} w={1080} h={FLOOR} c="#EAF4F0" />
      {Array.from({ length: 9 }).map((_, i) => (
        <Box key={i} x={0} y={700 + i * 60} w={1080} h={3} c="#C7DCD4" />
      ))}
      <Box x={0} y={FLOOR} w={1080} h={620} c="#7A8B95" />
      <Box x={60} y={220} w={420} h={260} c="#F7F7F7" r={14} />
      <Box x={600} y={220} w={420} h={260} c="#F7F7F7" r={14} />
      <Box x={40} y={FLOOR - 260} w={1000} h={260} c="#FFFFFF" r={10} />
      <Box x={40} y={FLOOR - 290} w={1000} h={40} c="#3C4A52" r={8} />
      <circle cx={300} cy={FLOOR - 300} r={60} fill={color} />
      <Box x={680} y={FLOOR - 390} w={150} h={110} c="#E9B44C" r={20} />
    </>
  );
}

function Office({ accent }: { accent: string }) {
  return (
    <>
      <Box x={0} y={0} w={1080} h={FLOOR} c="#DDE6EE" />
      <Box x={0} y={FLOOR} w={1080} h={620} c="#56626E" />
      <Box x={90} y={200} w={900} h={420} c="#AFC9DD" r={10} />
      {[0, 1, 2].map((i) => (
        <Box key={i} x={90 + i * 300} y={200} w={8} h={420} c="#fff" />
      ))}
      <Box x={60} y={FLOOR - 220} w={960} h={40} c="#8A6A4C" r={6} />
      <Box x={380} y={FLOOR - 460} w={320} h={220} c="#2E3440" r={14} />
      <Box x={400} y={FLOOR - 440} w={280} h={180} c={accent} r={8} o={0.8} />
      <Box x={520} y={FLOOR - 240} w={40} h={30} c="#2E3440" />
    </>
  );
}

function Outdoor({ t }: { t: number }) {
  return (
    <>
      <rect width={1080} height={FLOOR} fill="url(#sky)" />
      <circle cx={860} cy={260} r={110} fill="#FFE27A" />
      {[0, 1].map((i) => (
        <g key={i} transform={`translate(${((t * 20 + i * 520) % 1400) - 200} ${180 + i * 160})`}>
          <ellipse cx={0} cy={0} rx={110} ry={40} fill="#fff" opacity={0.9} />
          <ellipse cx={60} cy={-20} rx={70} ry={40} fill="#fff" opacity={0.9} />
        </g>
      ))}
      <ellipse cx={250} cy={FLOOR + 40} rx={600} ry={260} fill="#7CC46A" />
      <ellipse cx={900} cy={FLOOR + 80} rx={600} ry={260} fill="#68B357" />
      <Box x={0} y={FLOOR + 60} w={1080} h={560} c="#5DA84D" />
      <Box x={130} y={FLOOR - 380} w={50} h={300} c="#7A5233" />
      <circle cx={155} cy={FLOOR - 420} r={130} fill="#3E8E3A" />
    </>
  );
}

function Classroom({ color }: { color: string }) {
  return (
    <>
      <Box x={0} y={0} w={1080} h={FLOOR} c="#F6EBD9" />
      <Box x={0} y={FLOOR} w={1080} h={620} c="#C79A6B" />
      <Box x={80} y={180} w={920} h={520} c="#8B5E3C" r={18} />
      <Box x={110} y={210} w={860} h={460} c="#2F5D50" r={10} />
      <Box x={180} y={300} w={360} h={10} c="#E8F1EC" o={0.6} />
      <Box x={180} y={360} w={260} h={10} c="#E8F1EC" o={0.6} />
      <Box x={180} y={420} w={420} h={10} c="#E8F1EC" o={0.6} />
      <circle cx={820} cy={400} r={70} fill="none" stroke="#E8F1EC" strokeWidth={10} opacity={0.6} />
      <Box x={110} y={680} w={860} h={22} c="#6E4A2F" />
      <Box x={140} y={668} w={60} h={14} c={color} r={4} />
    </>
  );
}

function Shop({ color, accent }: { color: string; accent: string }) {
  const stripes = Array.from({ length: 9 });
  return (
    <>
      <Box x={0} y={0} w={1080} h={FLOOR} c="#FFF6E5" />
      <Box x={0} y={FLOOR} w={1080} h={620} c="#D8C3A5" />
      {stripes.map((_, i) => (
        <Box key={i} x={i * 120} y={120} w={120} h={140} c={i % 2 ? "#fff" : color} />
      ))}
      {[0, 1, 2].map((row) => (
        <g key={row}>
          <Box x={80} y={380 + row * 230} w={920} h={22} c="#A47148" />
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Box key={i} x={110 + i * 150} y={290 + row * 230} w={100} h={90} c={[accent, color, "#FF8A65", "#9575CD"][(i + row) % 4]} r={12} o={0.85} />
          ))}
        </g>
      ))}
    </>
  );
}

/** Gradient dùng chung cho các bối cảnh (đặt một lần trong mỗi <svg>). */
export const SettingDefs: React.FC<{ accent: string }> = ({ accent }) => (
  <defs>
    <linearGradient id="studio" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor={accent} stopOpacity={0.55} />
      <stop offset="1" stopColor="#111827" />
    </linearGradient>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#6EC6FF" />
      <stop offset="1" stopColor="#CDEBFF" />
    </linearGradient>
  </defs>
);

/** Vẽ một trong 7 bối cảnh gốc (toạ độ 1080x1920, sàn ở y=1300). Trả về null nếu không phải bối cảnh gốc. */
export function SettingArt({ setting, color, accent, t }: { setting: string; color: string; accent: string; t: number }) {
  switch (setting) {
    case "living_room":
      return <LivingRoom color={color} />;
    case "kitchen":
      return <Kitchen color={color} />;
    case "office":
      return <Office accent={accent} />;
    case "outdoor":
      return <Outdoor t={t} />;
    case "classroom":
      return <Classroom color={color} />;
    case "shop":
      return <Shop color={color} accent={accent} />;
    case "studio":
      return <Studio color={color} accent={accent} t={t} />;
    default:
      return null;
  }
}

export const SettingBackdrop: React.FC<{ setting: Setting; color: string; accent: string }> = ({ setting, color, accent }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const t = frame / fps;
  // phủ kín khung (cover) cho mọi tỉ lệ
  return (
    <AbsoluteFill data-testid={`setting-${setting}`}>
      <svg width={width} height={height} viewBox="0 0 1080 1920" preserveAspectRatio="xMidYMax slice">
        <SettingDefs accent={accent} />
        <SettingArt setting={setting} color={color} accent={accent} t={t} />
      </svg>
      {/* làm tối nhẹ để chữ trắng luôn đọc được */}
      <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(10,12,20,0.35), rgba(10,12,20,0.05) 45%, rgba(10,12,20,0.55))" }} />
    </AbsoluteFill>
  );
};
