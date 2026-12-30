/** Đạo cụ SVG tự vẽ, vẽ quanh gốc (0,0), cỡ khoảng 200px trong khung 1080x1920. */

const PROP_ART: Record<string, (t: number, accent: string) => React.ReactNode> = {
  sun: (t) => (
    <>
      {Array.from({ length: 12 }).map((_, i) => (
        <rect key={i} x={-8} y={-190} width={16} height={60} rx={8} fill="#FFD24A" transform={`rotate(${i * 30 + t * 20})`} />
      ))}
      <circle r={110} fill="#FFC21A" />
      <circle r={86} fill="#FFDD55" />
    </>
  ),
  lounger: () => (
    <>
      <path d="M -260 0 L 170 0 L 260 -150" stroke="#B45309" strokeWidth={22} fill="none" strokeLinecap="round" />
      <rect x={-260} y={-34} width={440} height={34} rx={14} fill="#38BDF8" />
      <path d="M 170 -34 L 250 -170" stroke="#38BDF8" strokeWidth={34} strokeLinecap="round" />
      <line x1={-230} y1={0} x2={-230} y2={70} stroke="#B45309" strokeWidth={16} />
      <line x1={150} y1={0} x2={150} y2={70} stroke="#B45309" strokeWidth={16} />
    </>
  ),
  sunglasses: () => (
    <>
      <rect x={-70} y={-18} width={60} height={36} rx={14} fill="#111827" />
      <rect x={10} y={-18} width={60} height={36} rx={14} fill="#111827" />
      <rect x={-12} y={-8} width={24} height={8} fill="#111827" />
    </>
  ),
  bed: (_t, accent) => (
    <>
      <rect x={-320} y={-60} width={640} height={110} rx={20} fill="#F5F5F5" />
      <rect x={-320} y={-60} width={360} height={110} rx={20} fill={accent} opacity={0.75} />
      <rect x={-340} y={-200} width={40} height={300} rx={14} fill="#8B5E3C" />
      <rect x={300} y={-110} width={40} height={210} rx={14} fill="#8B5E3C" />
      <rect x={-290} y={-110} width={150} height={60} rx={28} fill="#FFFFFF" />
    </>
  ),
  dumbbell: () => (
    <>
      <rect x={-70} y={-10} width={140} height={20} rx={8} fill="#9CA3AF" />
      <rect x={-100} y={-40} width={36} height={80} rx={10} fill="#1F2937" />
      <rect x={64} y={-40} width={36} height={80} rx={10} fill="#1F2937" />
    </>
  ),
  food: () => (
    <>
      <ellipse cx={0} cy={0} rx={110} ry={36} fill="#FFFFFF" />
      <path d="M -90 -6 Q 0 70 90 -6 Z" fill="#E5E7EB" />
      <circle cx={-30} cy={-22} r={26} fill="#F97316" />
      <circle cx={20} cy={-28} r={22} fill="#22C55E" />
      <circle cx={52} cy={-16} r={18} fill="#EF4444" />
    </>
  ),
  water: () => (
    <>
      <rect x={-34} y={-110} width={68} height={140} rx={16} fill="#BAE6FD" opacity={0.9} />
      <rect x={-34} y={-50} width={68} height={80} rx={14} fill="#38BDF8" />
      <rect x={-22} y={-130} width={44} height={24} rx={6} fill="#0EA5E9" />
    </>
  ),
  pot: () => (
    <>
      <rect x={-120} y={-90} width={240} height={110} rx={24} fill="#6B7280" />
      <rect x={-140} y={-100} width={280} height={24} rx={12} fill="#4B5563" />
      <rect x={-190} y={-70} width={60} height={18} rx={9} fill="#374151" />
      <rect x={130} y={-70} width={60} height={18} rx={9} fill="#374151" />
      <rect x={-160} y={20} width={320} height={26} rx={8} fill="#1F2937" />
    </>
  ),
  book: (_t, accent) => (
    <>
      <path d="M 0 -60 Q -60 -80 -110 -60 L -110 50 Q -60 30 0 50 Z" fill="#FFFFFF" stroke={accent} strokeWidth={10} />
      <path d="M 0 -60 Q 60 -80 110 -60 L 110 50 Q 60 30 0 50 Z" fill="#F8FAFC" stroke={accent} strokeWidth={10} />
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <rect x={-90} y={-36 + i * 24} width={70} height={6} rx={3} fill="#CBD5E1" />
          <rect x={20} y={-36 + i * 24} width={70} height={6} rx={3} fill="#CBD5E1" />
        </g>
      ))}
    </>
  ),
  phone: (t) => (
    <>
      <rect x={-50} y={-90} width={100} height={180} rx={18} fill="#111827" />
      <rect x={-40} y={-76} width={80} height={150} rx={10} fill="#60A5FA" opacity={0.6 + 0.4 * Math.abs(Math.sin(t * 2))} />
    </>
  ),
  bag: (_t, accent) => (
    <>
      <path d="M -45 -70 Q 0 -140 45 -70" stroke="#7C2D12" strokeWidth={12} fill="none" />
      <rect x={-80} y={-70} width={160} height={170} rx={16} fill={accent} />
      <rect x={-80} y={-70} width={160} height={30} rx={10} fill="#000" opacity={0.12} />
    </>
  ),
  cart: () => (
    <>
      <path d="M -170 -160 L -120 -160 L -80 20 L 130 20 L 160 -110 L -100 -110" stroke="#475569" strokeWidth={16} fill="#E2E8F0" fillOpacity={0.5} strokeLinejoin="round" />
      <circle cx={-60} cy={70} r={26} fill="#1F2937" />
      <circle cx={110} cy={70} r={26} fill="#1F2937" />
      <rect x={-60} y={-160} width={70} height={60} rx={8} fill="#F97316" />
      <rect x={20} y={-150} width={60} height={50} rx={8} fill="#22C55E" />
    </>
  ),
  gift: (t, accent) => {
    const lid = Math.min(1, Math.max(0, (t - 0.6) * 1.4));
    return (
      <>
        <rect x={-120} y={-100} width={240} height={180} rx={14} fill={accent} />
        <rect x={-18} y={-100} width={36} height={180} fill="#FFFFFF" />
        <g transform={`translate(${lid * 110} ${-lid * 160}) rotate(${lid * 35})`}>
          <rect x={-135} y={-140} width={270} height={50} rx={12} fill={accent} />
          <rect x={-18} y={-140} width={36} height={50} fill="#FFFFFF" />
        </g>
      </>
    );
  },
  umbrella: (_t, accent) => (
    <>
      <path d="M -220 0 Q 0 -230 220 0 Q 165 -30 110 0 Q 55 -30 0 0 Q -55 -30 -110 0 Q -165 -30 -220 0 Z" fill={accent} />
      <line x1={0} y1={-110} x2={0} y2={260} stroke="#374151" strokeWidth={12} />
      <path d="M 0 260 q 0 40 -36 40" stroke="#374151" strokeWidth={12} fill="none" />
    </>
  ),
  broom: () => (
    <>
      <rect x={-8} y={-280} width={16} height={300} rx={8} fill="#A16207" />
      <path d="M -70 20 L 70 20 L 50 120 L -50 120 Z" fill="#FACC15" />
    </>
  ),
  towel: () => <path d="M -90 -60 L 90 -60 L 70 80 L -70 80 Z" fill="#F9A8D4" stroke="#EC4899" strokeWidth={6} />,
  desk: () => (
    <>
      <rect x={-320} y={-30} width={640} height={36} rx={10} fill="#A47148" />
      <rect x={-290} y={6} width={30} height={190} fill="#7C5434" />
      <rect x={260} y={6} width={30} height={190} fill="#7C5434" />
    </>
  ),
  laptop: (t) => (
    <>
      <rect x={-120} y={-170} width={240} height={150} rx={12} fill="#1F2937" />
      <rect x={-104} y={-156} width={208} height={122} rx={6} fill="#93C5FD" opacity={0.7 + 0.3 * Math.sin(t * 3)} />
      <rect x={-150} y={-20} width={300} height={20} rx={8} fill="#374151" />
    </>
  ),
  coins: (t) => (
    <>
      {[0, 1, 2, 3, 4].map((i) => (
        <ellipse key={i} cx={-60} cy={-i * 18} rx={60} ry={20} fill="#FBBF24" stroke="#B45309" strokeWidth={5} />
      ))}
      {[0, 1, 2].map((i) => (
        <ellipse key={i} cx={70} cy={-i * 18 - (i === 2 ? Math.abs(Math.sin(t * 4)) * 20 : 0)} rx={60} ry={20} fill="#FCD34D" stroke="#B45309" strokeWidth={5} />
      ))}
    </>
  ),
  clock: (t) => (
    <>
      <circle r={90} fill="#FFFFFF" stroke="#EF4444" strokeWidth={14} />
      <line x1={0} y1={0} x2={0} y2={-60} stroke="#111827" strokeWidth={10} strokeLinecap="round" transform={`rotate(${t * 360})`} />
      <line x1={0} y1={0} x2={40} y2={0} stroke="#111827" strokeWidth={10} strokeLinecap="round" />
      <circle cx={-60} cy={-90} r={22} fill="#EF4444" />
      <circle cx={60} cy={-90} r={22} fill="#EF4444" />
    </>
  ),
  // Đạo cụ cho chuyện lịch sử / sự kiện: nét đơn giản, không bạo lực
  map: (_t, accent) => (
    <>
      <rect x={-190} y={-130} width={380} height={260} rx={10} fill="#FEF3C7" stroke="#92400E" strokeWidth={8} />
      <path d="M -150 60 Q -60 -40 20 30 T 150 -60" stroke={accent} strokeWidth={10} fill="none" strokeDasharray="22 16" strokeLinecap="round" />
      <path d="M 130 -80 L 170 -40 M 170 -80 L 130 -40" stroke="#DC2626" strokeWidth={10} strokeLinecap="round" />
      <path d="M -110 -90 Q -90 -60 -120 -30" stroke="#92400E" strokeWidth={5} fill="none" opacity={0.5} />
    </>
  ),
  vehicle: (t) => (
    <g transform={`translate(${-260 + Math.min(1, t / 2.5) * 260} 0)`}>
      <rect x={-170} y={-90} width={340} height={90} rx={18} fill="#4B5563" />
      <rect x={-80} y={-150} width={170} height={66} rx={14} fill="#6B7280" />
      <rect x={80} y={-128} width={170} height={20} rx={8} fill="#6B7280" />
      <rect x={-190} y={-6} width={380} height={56} rx={28} fill="#1F2937" />
      {[-140, -70, 0, 70, 140].map((x) => (
        <circle key={x} cx={x} cy={22} r={20} fill="#9CA3AF" transform={`rotate(${t * 240} ${x} 22)`} />
      ))}
    </g>
  ),
  gate: (t) => {
    const fall = Math.min(1, Math.max(0, (t - 0.8) / 0.9));
    return (
      <>
        <rect x={-230} y={-330} width={40} height={340} fill="#374151" />
        <rect x={190} y={-330} width={40} height={340} fill="#374151" />
        <g transform={`rotate(${fall * 78} -190 0)`}>
          <rect x={-190} y={-300} width={380} height={300} fill="none" stroke="#6B7280" strokeWidth={14} />
          {[-120, -50, 20, 90, 160].map((x) => (
            <line key={x} x1={x} y1={-300} x2={x} y2={0} stroke="#6B7280" strokeWidth={10} />
          ))}
        </g>
      </>
    );
  },
  flag: (t, accent) => (
    <>
      <line x1={0} y1={0} x2={0} y2={-320} stroke="#374151" strokeWidth={12} strokeLinecap="round" />
      <path d={`M 0 -320 Q 70 ${-340 + Math.sin(t * 4) * 12} 150 -310 L 150 -220 Q 70 ${-250 + Math.sin(t * 4) * 12} 0 -230 Z`} fill={accent} />
    </>
  ),
  throne: (_t, accent) => (
    <>
      <rect x={-150} y={-420} width={300} height={360} rx={30} fill="#D4A73C" />
      <rect x={-115} y={-385} width={230} height={290} rx={20} fill="#B91C1C" />
      <rect x={-190} y={-120} width={380} height={70} rx={16} fill="#E9C46A" />
      <rect x={-170} y={-50} width={40} height={60} fill="#D4A73C" />
      <rect x={130} y={-50} width={40} height={60} fill="#D4A73C" />
      <circle cx={0} cy={-430} r={26} fill={accent} />
    </>
  ),
  gavel: (t) => (
    <g transform={`rotate(${-25 + Math.max(0, Math.sin(t * 5)) * 30})`}>
      <rect x={-12} y={-20} width={24} height={150} rx={10} fill="#C08A4D" stroke="#F5E6C4" strokeWidth={5} />
      <rect x={-70} y={-70} width={140} height={60} rx={16} fill="#A0703F" stroke="#F5E6C4" strokeWidth={6} />
      <rect x={-78} y={-62} width={16} height={44} rx={6} fill="#C9A227" />
      <rect x={62} y={-62} width={16} height={44} rx={6} fill="#C9A227" />
    </g>
  ),
  scales: (t) => {
    const tilt = Math.sin(t * 2) * 8;
    return (
      <>
        <rect x={-8} y={-260} width={16} height={260} fill="#C9A227" />
        <rect x={-70} y={-10} width={140} height={20} rx={8} fill="#C9A227" />
        <g transform={`rotate(${tilt} 0 -250)`}>
          <rect x={-150} y={-258} width={300} height={14} rx={7} fill="#C9A227" />
          <path d="M -150 -250 L -190 -150 L -110 -150 Z" fill="none" stroke="#C9A227" strokeWidth={5} />
          <path d="M 150 -250 L 110 -150 L 190 -150 Z" fill="none" stroke="#C9A227" strokeWidth={5} />
          <ellipse cx={-150} cy={-148} rx={50} ry={14} fill="#E9C46A" />
          <ellipse cx={150} cy={-148} rx={50} ry={14} fill="#E9C46A" />
        </g>
      </>
    );
  },
  toilet: () => (
    <>
      <rect x={10} y={-330} width={150} height={190} rx={18} fill="#F8FAFC" stroke="#94A3B8" strokeWidth={6} />
      <path d="M -150 -150 L 170 -150 Q 170 -40 60 -20 L 50 0 L -40 0 L -50 -20 Q -150 -40 -150 -150 Z" fill="#FFFFFF" stroke="#94A3B8" strokeWidth={6} />
      <ellipse cx={10} cy={-150} rx={160} ry={26} fill="#E2E8F0" stroke="#94A3B8" strokeWidth={6} />
    </>
  ),
  can: (t, accent) => (
    <>
      <rect x={-50} y={-150} width={100} height={150} rx={14} fill={accent} />
      <rect x={-50} y={-110} width={100} height={46} fill="#FFFFFF" opacity={0.85} />
      <ellipse cx={0} cy={-150} rx={50} ry={12} fill="#CBD5E1" />
      <g transform={`rotate(${-Math.min(60, t * 80)} 18 -152)`}>
        <rect x={-6} y={-160} width={30} height={12} rx={6} fill="#94A3B8" />
      </g>
    </>
  ),
  scroll: () => (
    <>
      <rect x={-110} y={-150} width={220} height={260} fill="#F5E6C4" stroke="#C9A227" strokeWidth={5} />
      {[-100, -60, -20, 20, 60].map((y) => (
        <rect key={y} x={-80} y={y} width={160} height={10} rx={5} fill="#A16207" opacity={0.5} />
      ))}
      <rect x={-130} y={-170} width={260} height={30} rx={15} fill="#B45309" />
      <rect x={-130} y={100} width={260} height={30} rx={15} fill="#B45309" />
    </>
  ),
  // --- Nông nghiệp & lịch sử ---
  sickle: () => (
    <>
      <rect x={-12} y={0} width={24} height={110} rx={10} fill="#8B5E3C" />
      <path d="M 0 4 C -10 -90 70 -150 140 -110 C 90 -120 40 -80 26 4 Z" fill="#CBD5E1" stroke="#64748B" strokeWidth={5} />
      {[0, 1, 2, 3].map((i) => (
        <path key={i} d={`M ${30 + i * 24} ${-100 - i * 6} l 6 10`} stroke="#64748B" strokeWidth={4} />
      ))}
    </>
  ),
  rice: (t) => (
    <>
      {[-40, -20, 0, 20, 40].map((x, i) => (
        <g key={x}>
          <path d={`M ${x * 0.4} 60 Q ${x * 0.7} -40 ${x + Math.sin(t * 1.5 + i) * 6} -120`} stroke="#B88A1E" strokeWidth={7} fill="none" strokeLinecap="round" />
          {[0, 1, 2, 3].map((k) => (
            <ellipse key={k} cx={x + Math.sin(t * 1.5 + i) * 6 + (k % 2 ? 8 : -8)} cy={-110 + k * 16} rx={7} ry={11} fill="#E9C45A" />
          ))}
        </g>
      ))}
      <rect x={-34} y={20} width={68} height={16} rx={6} fill="#8B5E3C" />
    </>
  ),
  hoe: () => (
    <>
      <rect x={-10} y={-200} width={20} height={300} rx={8} fill="#8B5E3C" />
      <path d="M -10 -200 L -110 -170 L -100 -140 L -10 -165 Z" fill="#94A3B8" stroke="#475569" strokeWidth={5} />
    </>
  ),
  pole: (t) => (
    <>
      <rect x={-260} y={-10} width={520} height={18} rx={9} fill="#A16207" />
      {[-230, 230].map((x) => (
        <g key={x} transform={`rotate(${Math.sin(t * 5) * 4} ${x} 0)`}>
          <line x1={x - 40} y1={0} x2={x - 50} y2={130} stroke="#78350F" strokeWidth={4} />
          <line x1={x + 40} y1={0} x2={x + 50} y2={130} stroke="#78350F" strokeWidth={4} />
          <path d={`M ${x - 70} 130 L ${x + 70} 130 L ${x + 50} 200 L ${x - 50} 200 Z`} fill="#D6A85C" stroke="#92400E" strokeWidth={5} />
        </g>
      ))}
    </>
  ),
  anvil: (t) => (
    <>
      <path d="M -150 -60 L 150 -60 Q 190 -60 200 -30 L 90 -20 L 60 30 L -60 30 L -90 -20 L -150 -20 Z" fill="#374151" />
      <rect x={-80} y={30} width={160} height={70} rx={6} fill="#4B5563" />
      <rect x={-40} y={-80} width={110} height={22} rx={6} fill="#F97316" opacity={0.7 + Math.sin(t * 8) * 0.2} />
    </>
  ),
  vase: (_t, accent) => (
    <>
      <rect x={-90} y={40} width={180} height={40} rx={6} fill="#E5E7EB" />
      <path d="M -40 -150 Q -60 -120 -30 -100 Q -90 -40 -60 20 Q -40 40 0 40 Q 40 40 60 20 Q 90 -40 30 -100 Q 60 -120 40 -150 Z" fill="#B5651D" />
      <path d="M -66 -40 Q 0 -20 66 -40" stroke={accent} strokeWidth={10} fill="none" opacity={0.8} />
      <path d="M -60 -10 Q 0 6 60 -10" stroke="#F5DEB3" strokeWidth={6} fill="none" />
    </>
  ),
  buffalo: (t) => (
    <g transform={`translate(0 ${Math.sin(t * 2) * 3})`}>
      <ellipse cx={0} cy={-70} rx={190} ry={95} fill="#4B5563" />
      {[-130, -60, 70, 140].map((x) => (
        <rect key={x} x={x - 16} y={-10} width={32} height={90} rx={10} fill="#374151" />
      ))}
      <ellipse cx={-210} cy={-110} rx={70} ry={55} fill="#4B5563" />
      <path d="M -250 -150 Q -330 -170 -320 -110 M -170 -150 Q -100 -190 -110 -120" stroke="#E5E7EB" strokeWidth={14} fill="none" strokeLinecap="round" />
      <circle cx={-235} cy={-115} r={7} fill="#111827" />
      <path d={`M 186 -80 q 30 ${20 + Math.sin(t * 4) * 10} 10 60`} stroke="#374151" strokeWidth={10} fill="none" />
    </g>
  ),
  stone_tool: () => (
    <>
      <rect x={-8} y={-10} width={16} height={130} rx={6} fill="#8B5E3C" />
      <path d="M -60 -40 L 40 -90 L 70 -30 L -20 10 Z" fill="#9CA3AF" stroke="#4B5563" strokeWidth={5} />
      <path d="M -20 -20 L 30 -50" stroke="#6B7280" strokeWidth={4} />
    </>
  ),
  // --- Sức khoẻ & khoa học ---
  stethoscope: () => (
    <>
      <path d="M -50 -110 Q -60 0 0 30 Q 60 0 50 -110" stroke="#334155" strokeWidth={10} fill="none" strokeLinecap="round" />
      <path d="M 0 30 Q 10 100 70 110" stroke="#334155" strokeWidth={10} fill="none" />
      <circle cx={80} cy={112} r={26} fill="#94A3B8" stroke="#475569" strokeWidth={6} />
      <circle cx={-50} cy={-114} r={9} fill="#475569" />
      <circle cx={50} cy={-114} r={9} fill="#475569" />
    </>
  ),
  pill: (t, accent) => (
    <g transform={`rotate(${Math.sin(t * 2) * 8})`}>
      <rect x={-70} y={-28} width={140} height={56} rx={28} fill="#FFFFFF" stroke="#CBD5E1" strokeWidth={4} />
      <path d="M 0 -28 L -42 -28 A 28 28 0 0 0 -42 28 L 0 28 Z" fill={accent} />
      <circle cx={90} cy={30} r={16} fill="#F87171" />
      <circle cx={-90} cy={40} r={13} fill="#60A5FA" />
    </g>
  ),
  thermometer: (t) => (
    <>
      <rect x={-16} y={-130} width={32} height={200} rx={16} fill="#F8FAFC" stroke="#94A3B8" strokeWidth={5} />
      <rect x={-7} y={-60 - Math.abs(Math.sin(t * 1.5)) * 50} width={14} height={140 + Math.abs(Math.sin(t * 1.5)) * 50} rx={7} fill="#EF4444" />
      <circle cx={0} cy={86} r={30} fill="#EF4444" stroke="#94A3B8" strokeWidth={5} />
    </>
  ),
  mat: (_t, accent) => (
    <>
      <rect x={-300} y={-20} width={600} height={40} rx={14} fill={accent} opacity={0.85} />
      <ellipse cx={300} cy={0} rx={30} ry={28} fill={accent} />
      <path d="M -260 0 L 260 0" stroke="#FFFFFF" strokeWidth={4} opacity={0.5} strokeDasharray="18 14" />
    </>
  ),
  flask: (t) => (
    <>
      <path d="M -24 -140 L 24 -140 L 24 -60 L 90 70 Q 100 96 70 96 L -70 96 Q -100 96 -90 70 L -24 -60 Z" fill="#F0F9FF" stroke="#64748B" strokeWidth={6} opacity={0.95} />
      <path d="M -60 20 L 60 20 L 90 70 Q 100 96 70 96 L -70 96 Q -100 96 -90 70 Z" fill="#22C55E" opacity={0.8} />
      {[0, 1, 2].map((i) => (
        <circle key={i} cx={-20 + i * 20} cy={-150 - ((t * 60 + i * 40) % 120)} r={10 - i * 2} fill="#86EFAC" opacity={0.7} />
      ))}
      <rect x={-32} y={-152} width={64} height={16} rx={6} fill="#64748B" />
    </>
  ),
  microscope: () => (
    <>
      <rect x={-110} y={110} width={220} height={36} rx={10} fill="#334155" />
      <path d="M 40 110 Q 90 20 40 -60" stroke="#475569" strokeWidth={28} fill="none" strokeLinecap="round" />
      <rect x={-50} y={-160} width={56} height={170} rx={14} fill="#64748B" transform="rotate(-20 -22 -75)" />
      <rect x={-90} y={20} width={150} height={20} rx={6} fill="#94A3B8" />
      <rect x={-60} y={-182} width={40} height={30} rx={6} fill="#1E293B" transform="rotate(-20 -40 -167)" />
    </>
  ),
  // --- Tiền bạc ---
  cash: (t) => (
    <>
      {[0, 1, 2, 3].map((i) => (
        <g key={i} transform={`translate(${Math.sin(t * 3 + i) * (i === 3 ? 18 : 2)} ${-i * 16}) rotate(${i === 3 ? Math.sin(t * 3) * 10 : 0})`}>
          <rect x={-110} y={-40} width={220} height={80} rx={8} fill="#86EFAC" stroke="#15803D" strokeWidth={5} />
          <circle r={24} fill="#BBF7D0" stroke="#15803D" strokeWidth={4} />
          <text y={9} textAnchor="middle" fontSize={26} fontWeight={700} fill="#15803D">đ</text>
        </g>
      ))}
    </>
  ),
  wallet: (_t, accent) => (
    <>
      <rect x={-90} y={-60} width={180} height={120} rx={18} fill="#7C4A21" />
      <rect x={-70} y={-82} width={130} height={40} rx={6} fill="#86EFAC" stroke="#15803D" strokeWidth={4} />
      <rect x={20} y={-20} width={86} height={50} rx={14} fill={accent} />
      <circle cx={70} cy={5} r={9} fill="#FFFFFF" />
    </>
  ),
  jars: (t) => (
    <>
      {[-150, 0, 150].map((x, i) => {
        const fill = [0.5, 0.3, 0.2][i];
        return (
          <g key={x}>
            <rect x={x - 55} y={-140} width={110} height={180} rx={22} fill="#E0F2FE" stroke="#64748B" strokeWidth={6} opacity={0.95} />
            <rect x={x - 49} y={40 - 170 * fill} width={98} height={170 * fill - 6} rx={16} fill={["#FACC15", "#60A5FA", "#F472B6"][i]} opacity={0.85} />
            <rect x={x - 62} y={-160} width={124} height={26} rx={8} fill="#64748B" />
            <text x={x} y={-55} textAnchor="middle" fontSize={34} fontWeight={800} fill="#334155">{[50, 30, 20][i]}%</text>
            <circle cx={x + 20} cy={-10 - ((t * 50 + i * 30) % 60)} r={10} fill="#FDE047" opacity={0.9} />
          </g>
        );
      })}
    </>
  ),
  chart: (t) => {
    const grow = Math.min(1, (t % 4) / 2);
    return (
      <>
        <rect x={-170} y={-150} width={340} height={260} rx={16} fill="#FFFFFF" stroke="#CBD5E1" strokeWidth={6} />
        {[0, 1, 2, 3].map((i) => (
          <rect key={i} x={-130 + i * 70} y={80 - (40 + i * 40) * grow} width={44} height={(40 + i * 40) * grow} rx={6} fill="#60A5FA" />
        ))}
        <path d={`M -130 60 L -60 30 L 10 0 L 80 -60`} stroke="#22C55E" strokeWidth={10} fill="none" strokeLinecap="round" />
        <path d="M 80 -60 l -34 4 M 80 -60 l -6 32" stroke="#22C55E" strokeWidth={10} strokeLinecap="round" />
      </>
    );
  },
  piggy: (t) => (
    <g transform={`translate(0 ${Math.abs(Math.sin(t * 4)) * -8})`}>
      <ellipse cx={0} cy={0} rx={130} ry={95} fill="#F9A8D4" />
      <circle cx={-110} cy={-10} r={40} fill="#F472B6" />
      <circle cx={-124} cy={-14} r={8} fill="#831843" />
      <circle cx={-100} cy={-14} r={8} fill="#831843" />
      <circle cx={-60} cy={-40} r={10} fill="#1F2937" />
      <path d="M -40 -90 L -20 -130 L 0 -88 Z" fill="#F472B6" />
      <rect x={-20} y={-100} width={60} height={12} rx={6} fill="#831843" />
      {[-70, -20, 40, 90].map((x) => (
        <rect key={x} x={x - 14} y={70} width={28} height={40} rx={8} fill="#F472B6" />
      ))}
      <circle cx={10} cy={-150 + ((t * 120) % 50)} r={20} fill="#FACC15" stroke="#CA8A04" strokeWidth={5} />
    </g>
  ),
  calculator: () => (
    <>
      <rect x={-80} y={-110} width={160} height={220} rx={18} fill="#334155" />
      <rect x={-62} y={-92} width={124} height={50} rx={8} fill="#BEF264" />
      {Array.from({ length: 9 }).map((_, i) => (
        <rect key={i} x={-58 + (i % 3) * 42} y={-28 + Math.floor(i / 3) * 42} width={32} height={32} rx={6} fill="#94A3B8" />
      ))}
    </>
  ),
};

export const PROP_IDS = Object.keys(PROP_ART);

export const PropArt: React.FC<{ id: string; x: number; y: number; scale?: number; rotate?: number; t: number; accent: string }> = ({ id, x, y, scale = 1, rotate = 0, t, accent }) => {
  const art = PROP_ART[id];
  if (!art) return null;
  return (
    <g data-prop={id} transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`}>
      {art(t, accent)}
    </g>
  );
};
