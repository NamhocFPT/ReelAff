/** Giờ Việt Nam (UTC+7, không đổi giờ mùa hè) cho ô chọn giờ đăng và lịch. */
const OFFSET_MS = 7 * 3600 * 1000;

export const parseIso = (iso: string) => new Date(/[zZ]|[+-]\d\d:\d\d$/.test(iso) ? iso : `${iso}Z`);

/** ISO -> "yyyy-mm-ddThh:mm" theo giờ VN (giá trị cho <input type="datetime-local">). */
export function toVnInput(iso: string): string {
  return new Date(parseIso(iso).getTime() + OFFSET_MS).toISOString().slice(0, 16);
}

/** "yyyy-mm-ddThh:mm" giờ VN -> ISO có múi giờ +07:00 (gửi lên máy chủ). */
export function fromVnInput(local: string): string {
  return `${local}:00+07:00`;
}

/** Ngày theo giờ VN, "yyyy-mm-dd". */
export const vnDayKey = (iso: string) => toVnInput(iso).slice(0, 10);

export const vnTime = (iso: string) => toVnInput(iso).slice(11, 16);

export function vnSlotLabel(iso: string, now = new Date()): string {
  const day = vnDayKey(iso);
  const today = vnDayKey(now.toISOString());
  const tomorrow = vnDayKey(new Date(now.getTime() + 86400000).toISOString());
  const [, m, d] = day.split("-");
  const name = day === today ? "Hôm nay" : day === tomorrow ? "Ngày mai" : `${d}/${m}`;
  return `${name} ${vnTime(iso)}`;
}

/** Cảnh báo ngay trên trình duyệt (máy chủ vẫn kiểm tra lại): quá khứ, vượt số Reel/ngày, quá gần nhau. */
export function scheduleWarnings(
  local: string,
  taken: string[],
  { perDay, gapHours, now = new Date() }: { perDay: number; gapHours: number; now?: Date },
): string[] {
  if (!local) return [];
  const when = parseIso(fromVnInput(local));
  const out: string[] = [];
  if (when.getTime() < now.getTime() + 5 * 60000) out.push("Giờ đăng phải sau hiện tại ít nhất 5 phút.");
  const day = local.slice(0, 10);
  const sameDay = taken.filter((t) => vnDayKey(t) === day).length;
  if (sameDay >= perDay) out.push(`Ngày này đã đủ ${sameDay}/${perDay} Reel.`);
  const near = taken.find((t) => Math.abs(parseIso(t).getTime() - when.getTime()) < gapHours * 3600000);
  if (near) out.push(`Hai Reel nên cách nhau ít nhất ${gapHours} giờ (đang có Reel lúc ${vnSlotLabel(near, now)}).`);
  return out;
}
