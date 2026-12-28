import { darken, lighten } from "./pose";

/** Trang phục vẽ chồng lên thân nhân vật (cắt theo đúng hình thân để không lem ra ngoài). */
export const OUTFITS = ["none", "tshirt", "hoodie", "apron", "suit", "sport", "raincoat"] as const;
export type Outfit = (typeof OUTFITS)[number];

const INK = "#1B1B1F";

export interface BodyShape {
  kind: "ellipse" | "rect";
  cx: number;
  cy: number;
  rx: number;
  ry: number;
}

/** Thân vẹt (Parrot.tsx) và thân các loài khác (khung chung trong Character.tsx). */
export const PARROT_BODY: BodyShape = { kind: "ellipse", cx: 100, cy: 150, rx: 50, ry: 58 };
export const CRITTER_BODY: BodyShape = { kind: "ellipse", cx: 100, cy: 164, rx: 48, ry: 50 };
export const ROBOT_BODY: BodyShape = { kind: "rect", cx: 100, cy: 164, rx: 44, ry: 46 };

export const OutfitLayer: React.FC<{ outfit?: Outfit | null; color?: string | null; accent: string; body: BodyShape; id: string }> = ({ outfit, color, accent, body, id }) => {
  if (!outfit || outfit === "none") return null;
  const c = color && /^#[0-9a-fA-F]{6}$/.test(color) ? color : "#3A86FF";
  const { cx, cy, rx, ry } = body;
  const top = cy - ry;
  const bottom = cy + ry;
  const neck = top + ry * 0.38;
  const clip = `outfit-clip-${id}`;
  const shape =
    body.kind === "ellipse" ? <ellipse cx={cx} cy={cy} rx={rx} ry={ry} /> : <rect x={cx - rx} y={cy - ry} width={rx * 2} height={ry * 2} rx={18} />;
  let inner: React.ReactNode = null;
  if (outfit === "tshirt" || outfit === "sport") {
    inner = (
      <>
        <path d={`M ${cx - rx - 4} ${neck} Q ${cx} ${neck + (outfit === "sport" ? 26 : 14)} ${cx + rx + 4} ${neck} L ${cx + rx + 4} ${bottom - ry * 0.25} L ${cx - rx - 4} ${bottom - ry * 0.25} Z`} fill={c} />
        {outfit === "sport" ? (
          <path d={`M ${cx - rx} ${cy + 6} L ${cx + rx} ${cy - 6}`} stroke={lighten(c, 0.6)} strokeWidth={8} />
        ) : (
          <circle cx={cx + rx * 0.35} cy={cy - 2} r={7} fill={accent} stroke={INK} strokeWidth={2} />
        )}
      </>
    );
  } else if (outfit === "hoodie") {
    inner = (
      <>
        <rect x={cx - rx - 4} y={neck - 6} width={rx * 2 + 8} height={ry * 2} fill={c} />
        <path d={`M ${cx - rx * 0.62} ${neck - 4} Q ${cx} ${neck + 22} ${cx + rx * 0.62} ${neck - 4}`} fill="none" stroke={darken(c, 0.3)} strokeWidth={6} />
        <line x1={cx - 8} y1={neck + 10} x2={cx - 9} y2={neck + 30} stroke={lighten(c, 0.7)} strokeWidth={3} />
        <line x1={cx + 8} y1={neck + 10} x2={cx + 9} y2={neck + 30} stroke={lighten(c, 0.7)} strokeWidth={3} />
        <path d={`M ${cx - rx * 0.5} ${cy + ry * 0.35} h ${rx} v ${ry * 0.3} h ${-rx} Z`} fill={darken(c, 0.15)} stroke={INK} strokeWidth={2} />
      </>
    );
  } else if (outfit === "apron") {
    inner = (
      <>
        <path d={`M ${cx - rx * 0.55} ${neck + 8} L ${cx + rx * 0.55} ${neck + 8} L ${cx + rx * 0.7} ${bottom} L ${cx - rx * 0.7} ${bottom} Z`} fill={c} stroke={INK} strokeWidth={2.5} />
        <line x1={cx - rx * 0.55} y1={neck + 8} x2={cx - rx * 0.3} y2={top} stroke={c} strokeWidth={5} />
        <line x1={cx + rx * 0.55} y1={neck + 8} x2={cx + rx * 0.3} y2={top} stroke={c} strokeWidth={5} />
        <rect x={cx - 14} y={cy + 6} width={28} height={18} rx={4} fill={darken(c, 0.15)} stroke={INK} strokeWidth={2} />
      </>
    );
  } else if (outfit === "suit") {
    inner = (
      <>
        <rect x={cx - rx - 4} y={neck - 6} width={rx * 2 + 8} height={ry * 2} fill={c} />
        <path d={`M ${cx - 16} ${neck - 6} L ${cx} ${cy + 18} L ${cx + 16} ${neck - 6} Z`} fill="#FFFFFF" stroke={INK} strokeWidth={2} />
        <path d={`M ${cx - 5} ${neck} L ${cx + 5} ${neck} L ${cx + 7} ${cy + 10} L ${cx} ${cy + 18} L ${cx - 7} ${cy + 10} Z`} fill={accent} stroke={INK} strokeWidth={1.5} />
        <circle cx={cx + 22} cy={cy + 22} r={3} fill={INK} />
        <circle cx={cx + 22} cy={cy + 34} r={3} fill={INK} />
      </>
    );
  } else if (outfit === "raincoat") {
    inner = (
      <>
        <rect x={cx - rx - 4} y={neck - 10} width={rx * 2 + 8} height={ry * 2} fill={c} />
        <line x1={cx} y1={neck - 10} x2={cx} y2={bottom} stroke={darken(c, 0.25)} strokeWidth={3} />
        {[0, 1, 2].map((i) => (
          <circle key={i} cx={cx + 9} cy={neck + 8 + i * 16} r={3.5} fill={darken(c, 0.4)} />
        ))}
      </>
    );
  }
  return (
    <g data-part={`outfit-${outfit}`}>
      <defs>
        <clipPath id={clip}>{shape}</clipPath>
      </defs>
      <g clipPath={`url(#${clip})`}>{inner}</g>
      {body.kind === "ellipse" ? (
        <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="none" stroke={INK} strokeWidth={3} />
      ) : (
        <rect x={cx - rx} y={cy - ry} width={rx * 2} height={ry * 2} rx={18} fill="none" stroke={INK} strokeWidth={3} />
      )}
    </g>
  );
};
