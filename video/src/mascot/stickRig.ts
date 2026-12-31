/**
 * Khung xương "Người que" (thuần hàm, dễ test): góc khớp theo tư thế / hoạt cảnh + động học thuận
 * (vai → khuỷu → tay, hông → gối → bàn chân). Toạ độ khung 200x240 như các nhân vật khác, chân
 * chạm đáy khung. Góc tính bằng độ trên màn hình: 0 = thẳng xuống, 90 = sang phải, -90 = sang
 * trái, 180 = thẳng lên. Khớp dưới (khuỷu / gối) cộng thêm vào góc khớp trên.
 *
 * Tự viết cho ReelAff; ý tưởng "mỗi lúc chỉ một thay đổi dễ thấy" học từ cách dàn dựng của
 * stickman-video-director (MIT) — không chép mã hay hình của dự án đó.
 */
import type { Pose } from "./pose";

export interface Limb {
  /** Góc khớp trên (vai / hông). */
  a: number;
  /** Gập khớp dưới (khuỷu / gối), cộng vào `a`. */
  b: number;
}

export interface StickPose {
  lean: number; // nghiêng thân quanh hông
  head: number; // nghiêng đầu
  armL: Limb;
  armR: Limb;
  legL: Limb;
  legR: Limb;
  dy: number; // nhún cả người (đơn vị khung 200)
  /** Hướng mặt khi đi / chạy: 1 = sang phải, -1 = sang trái, 0 = nhìn thẳng. */
  facing: -1 | 0 | 1;
}

export interface Pt {
  x: number;
  y: number;
}

export interface StickJoints {
  head: Pt;
  neck: Pt;
  shoulder: Pt;
  hip: Pt;
  elbowL: Pt;
  handL: Pt;
  elbowR: Pt;
  handR: Pt;
  kneeL: Pt;
  footL: Pt;
  kneeR: Pt;
  footR: Pt;
}

export const RIG = { headR: 25, neck: 25, upperArm: 33, foreArm: 31, thigh: 40, shin: 40, torso: 62, hipY: 158 } as const;

const rad = (d: number) => (d * Math.PI) / 180;
const step = (p: Pt, angle: number, len: number): Pt => ({ x: p.x + Math.sin(rad(angle)) * len, y: p.y + Math.cos(rad(angle)) * len });

const L = (a: number, b = 0): Limb => ({ a, b });
const STAND: StickPose = { lean: 0, head: 0, armL: L(-14, 10), armR: L(14, -10), legL: L(-7, 2), legR: L(7, -2), dy: 0, facing: 0 };

/** Đi / chạy: hai chân, hai tay so le theo nhịp (nhìn nghiêng). */
function gait(t: number, speed: number, swing: number, lean: number): StickPose {
  const ph = t * speed;
  const s = Math.sin(ph);
  const lift = (x: number) => Math.max(0, x);
  return {
    lean,
    head: 0,
    armL: L(-s * swing * 0.9, 25 + lift(s) * 40),
    armR: L(s * swing * 0.9, 25 + lift(-s) * 40),
    legL: L(s * swing, -lift(-s) * swing * 1.6),
    legR: L(-s * swing, -lift(s) * swing * 1.6),
    dy: -Math.abs(Math.cos(ph)) * (swing / 6),
    facing: 1,
  };
}

/** Tư thế theo hoạt cảnh (danh mục acting/catalog.json). Không có hoạt cảnh -> theo `pose`. */
export function stickPose(action: string | null | undefined, pose: Pose, t: number): StickPose {
  const w = Math.sin(t * 6);
  switch (action) {
    case "jog":
    case "late":
      return gait(t, 11, 42, 12);
    case "shopping":
    case "umbrella":
      return { ...gait(t, 6, 24, 3), armR: L(150, -20) };
    case "lift": {
      const up = (Math.sin(t * 3.2) + 1) / 2; // 0 = hạ tạ, 1 = đẩy lên
      const arm = 175 - (1 - up) * 85;
      return { ...STAND, armL: L(-arm, up * 5 - 60 * (1 - up)), armR: L(arm, -up * 5 + 60 * (1 - up)), legL: L(-14, 6), legR: L(14, -6), dy: (1 - up) * 3 };
    }
    case "eat":
    case "drink": {
      const sip = (Math.sin(t * (action === "eat" ? 6 : 2.4)) + 1) / 2;
      return { ...STAND, armR: L(40 + sip * 60, -150 - sip * 10), head: -4 + sip * 6 };
    }
    case "cook":
    case "clean":
      return { ...STAND, lean: Math.sin(t * 2.5) * 5, armL: L(-30, 50), armR: L(55 + Math.sin(t * 5) * 18, 40) };
    case "read":
    case "study":
    case "phone":
      return { ...STAND, head: 8, armL: L(-25, 95), armR: L(25, -95) };
    case "work":
      return { ...STAND, head: 6, armL: L(-30, 85 + Math.sin(t * 22) * 6), armR: L(30, -85 + Math.cos(t * 22) * 6) };
    case "think":
      return { ...STAND, head: -10, armL: L(-20, 80), armR: L(25, -155) };
    case "surprised":
      return { ...STAND, armL: L(-140, -25), armR: L(140, 25), legL: L(-16, 4), legR: L(16, -4), head: 0 };
    case "celebrate":
    case "hold_product":
      return { ...STAND, armL: L(-130 + w * 8, -22), armR: L(130 - w * 8, 22), legL: L(-14 - Math.abs(w) * 8, 10), legR: L(14 + Math.abs(w) * 8, -10) };
    case "laugh":
      return { ...STAND, lean: Math.sin(t * 14) * 4, head: -12, armL: L(-35, 120), armR: L(35, -120) };
    case "sad":
      return { ...STAND, lean: 10, head: 18, armL: L(-6, 4), armR: L(6, -4), dy: 4 };
    case "unbox":
      return { ...STAND, armL: L(-70, 70), armR: L(70, -70), legL: L(-12, 4), legR: L(12, -4) };
    case "point_product":
    case "compare":
      return { ...STAND, armR: L(98 + w * 3, -5), armL: L(-18, 15) };
    case "save_money":
      return { ...STAND, armR: L(55, -60), armL: L(-55, 60) };
    case "bath":
      return { ...STAND, armR: L(150 + Math.sin(t * 9) * 15, -40), armL: L(-120, 40) };
    case "harvest": {
      // cúi người, tay trái gom lúa, tay phải đưa liềm cắt qua lại
      const cut = Math.sin(t * 4);
      return { ...STAND, lean: 22, head: 12, armL: L(-40, 60), armR: L(60 + cut * 35, 30), legL: L(-16, 18), legR: L(16, -18), dy: 6 };
    }
    case "plant": {
      const dip = (Math.sin(t * 3) + 1) / 2;
      return { ...STAND, lean: 30 + dip * 8, head: 16, armL: L(-20, 10), armR: L(20 + dip * 10, -10), legL: L(-18, 20), legR: L(18, -20), dy: 8 };
    }
    case "dig": {
      const up = (Math.sin(t * 3.4) + 1) / 2; // giơ cuốc lên rồi bổ xuống
      return { ...STAND, lean: 10 + (1 - up) * 14, armL: L(-30 - up * 120, 40), armR: L(40 + up * 120, -40), legL: L(-16, 10), legR: L(16, -10) };
    }
    case "carry":
      return { ...gait(t, 5, 20, 2), armL: L(-160, -30), armR: L(160, 30) };
    case "forge": {
      const up = (Math.sin(t * 5) + 1) / 2; // búa lên xuống
      return { ...STAND, lean: 6, armL: L(-40, 50), armR: L(60 + up * 100, -20 - up * 30), legL: L(-14, 6), legR: L(14, -6) };
    }
    case "exhibit":
      return { ...STAND, head: 6, armR: L(95 + w * 2, 0), armL: L(-20, 70) };
    case "checkup":
      // một tay cầm ống nghe đưa ra phía trước, tay kia chống hông
      return { ...STAND, head: 4, armR: L(80 + w * 3, -30), armL: L(-40, 70) };
    case "medicine": {
      const up = (Math.sin(t * 2.4) + 1) / 2;
      return { ...STAND, armR: L(40 + up * 70, -150 - up * 10), armL: L(-30, 60), head: -6 + up * 4 };
    }
    case "stretch": {
      const s2 = Math.sin(t * 1.8);
      return { ...STAND, lean: s2 * 12, armL: L(-170 + s2 * 10, 10), armR: L(170 + s2 * 10, -10), legL: L(-12, 2), legR: L(12, -2) };
    }
    case "experiment": {
      const pour = (Math.sin(t * 2) + 1) / 2;
      return { ...STAND, head: 8, armL: L(-50, 70), armR: L(70 + pour * 20, -60 - pour * 30) };
    }
    case "count_money": {
      const flick = Math.sin(t * 7);
      return { ...STAND, head: 10, armL: L(-30, 95), armR: L(35 + flick * 12, -95 + flick * 10) };
    }
    case "pay":
      // đưa tiền / ví ra phía trước
      return { ...STAND, armR: L(85 + w * 3, -15), armL: L(-25, 40) };
    case "budget":
    case "piggy": {
      const drop = (Math.sin(t * 3) + 1) / 2;
      return { ...STAND, lean: 8, head: 10, armR: L(60 + drop * 20, -40), armL: L(-30, 50) };
    }
    case "invest":
      return { ...STAND, armR: L(120 + w * 5, -20), armL: L(-30, 60), head: -4 };
    case "sick":
    case "sunbathe":
    case "sleep":
      // nằm: cảnh xoay cả người; tay gối đầu, chân duỗi
      return { ...STAND, armL: L(-150, -120), armR: L(150, 120), legL: L(-4, 0), legR: L(6, 0) };
    default:
      break;
  }
  switch (pose) {
    case "wave":
      return { ...STAND, armR: L(150, -25 + Math.sin(t * 10) * 30) };
    case "point_left":
      return { ...STAND, armL: L(-95 + w * 2, 0) };
    case "point_right":
      return { ...STAND, armR: L(95 + w * 2, 0) };
    case "point_down":
      return { ...STAND, armR: L(45, -10) };
    case "wing_up":
      return { ...STAND, armR: L(165, -5) };
    case "surprised":
      return { ...STAND, armL: L(-140, -25), armR: L(140, 25) };
    case "thinking":
      return { ...STAND, head: -10, armL: L(-20, 80), armR: L(25, -155) };
    case "two_hands_up":
      return { ...STAND, armL: L(-160, 12), armR: L(160, -12), dy: Math.sin(t * 3) * 1.5 };
    case "thumbs_up":
      return { ...STAND, head: -4, armL: L(-18, 15), armR: L(110, -85) };
    case "hands_hips":
      return { ...STAND, armL: L(-42, 72), armR: L(42, -72), legL: L(-10, 2), legR: L(10, -2) };
    case "crossed_arms":
      return { ...STAND, head: 4, armL: L(-32, 108), armR: L(32, -108) };
    case "bow":
      return { ...STAND, lean: 22, head: 14, armL: L(-18, 10), armR: L(18, -10), dy: 3 };
    case "shrug":
      return { ...STAND, head: -6, armL: L(-68, -45), armR: L(68, 45), dy: -1.5 };
    case "present":
      return { ...STAND, head: -3, armL: L(-95, -18), armR: L(95, 18) };
    case "lean_forward":
      return { ...STAND, lean: 12, head: -4, armL: L(-28, 35), armR: L(82 + w * 4, -20) };
    case "cheer":
      return {
        ...STAND,
        armL: L(-145 + w * 10, -15),
        armR: L(145 - w * 10, 15),
        legL: L(-14 - Math.abs(w) * 6, 8),
        legR: L(14 + Math.abs(w) * 6, -8),
        dy: -Math.abs(w) * 4,
      };
    case "walk":
      return gait(t, 6, 26, 4);
    default:
      return { ...STAND, armL: L(-14 + w * 2, 10), armR: L(14 - w * 2, -10), dy: Math.sin(t * 2.4) * 1.5 };
  }
}

/** Động học thuận: vị trí các khớp trong khung 200x240. */
export function stickJoints(p: StickPose): StickJoints {
  const hip: Pt = { x: 100, y: RIG.hipY + p.dy };
  const shoulder = step(hip, 180 + p.lean, RIG.torso - 12);
  const neck = step(hip, 180 + p.lean, RIG.torso);
  const head = step(neck, 180 + p.lean + p.head * 0.5, RIG.headR);
  const elbowL = step(shoulder, p.armL.a, RIG.upperArm);
  const elbowR = step(shoulder, p.armR.a, RIG.upperArm);
  const kneeL = step(hip, p.legL.a, RIG.thigh);
  const kneeR = step(hip, p.legR.a, RIG.thigh);
  return {
    head,
    neck,
    shoulder,
    hip,
    elbowL,
    handL: step(elbowL, p.armL.a + p.armL.b, RIG.foreArm),
    elbowR,
    handR: step(elbowR, p.armR.a + p.armR.b, RIG.foreArm),
    kneeL,
    footL: step(kneeL, p.legL.a + p.legL.b, RIG.shin),
    kneeR,
    footR: step(kneeR, p.legR.a + p.legR.b, RIG.shin),
  };
}

/** Tiến độ vẽ từng nét (0..1) khi "vẽ tay hiện dần": đầu, thân, tay trái, tay phải, chân, mặt. */
export const STROKES = ["head", "torso", "armL", "armR", "legL", "legR", "face"] as const;
export function strokeProgress(reveal: number, index: number, count = STROKES.length): number {
  const per = 1 / count;
  return Math.max(0, Math.min(1, (reveal - index * per) / per));
}
