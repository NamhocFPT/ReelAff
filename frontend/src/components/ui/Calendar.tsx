const WEEKDAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

const iso = (y: number, m: number, d: number) =>
  `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

/** Các tuần của tháng (bắt đầu Thứ 2); ô trống ngoài tháng là null. `month` tính từ 0. */
export function monthWeeks(year: number, month: number): (number | null)[][] {
  const first = new Date(Date.UTC(year, month, 1)).getUTCDay(); // 0 = CN
  const offset = (first + 6) % 7;
  const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const cells: (number | null)[] = [...Array(offset).fill(null)];
  for (let d = 1; d <= days; d++) cells.push(d);
  while (cells.length % 7) cells.push(null);
  const weeks: (number | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

/** Lịch tháng; tuần chứa `today` tô vàng (theo Figma), ngày có lịch đăng có chấm. */
export function Calendar({
  year,
  month,
  today,
  marked = [],
}: {
  year: number;
  month: number;
  today: number;
  marked?: string[];
}) {
  const weeks = monthWeeks(year, month);
  const markedSet = new Set(marked);
  return (
    <div>
      <p className="mb-3 text-sm text-muted">
        Tháng {month + 1}/{year}
      </p>
      <div className="grid grid-cols-7 gap-y-2 text-center text-sm">
        {WEEKDAYS.map((w) => (
          <span key={w} className="pb-1 text-xs text-muted">
            {w}
          </span>
        ))}
        {weeks.map((week, wi) => {
          const current = week.includes(today);
          return week.map((d, di) => {
            const first = di === 0;
            const last = di === 6;
            const cls = current
              ? `bg-primary text-on-accent font-semibold ${first ? "rounded-l-full" : ""} ${last ? "rounded-r-full" : ""}`
              : "";
            return (
              <span
                key={`${wi}-${di}`}
                data-testid={current && d ? "current-week-day" : undefined}
                className={`relative py-2 ${cls}`}
              >
                {d ?? ""}
                {d && markedSet.has(iso(year, month, d)) && (
                  <span
                    aria-label="có lịch đăng"
                    className={`absolute bottom-0.5 left-1/2 size-1 -translate-x-1/2 rounded-full ${current ? "bg-on-accent" : "bg-mint"}`}
                  />
                )}
              </span>
            );
          });
        })}
      </div>
    </div>
  );
}
