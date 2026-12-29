import { describe, expect, it } from "vitest";

import { figureBox, fitSubtitle, marksCeilingSvg, stageView } from "./layout";
import { FLOOR } from "./stages";

const FRAMES = [
  { width: 1080, height: 1920 },
  { width: 720, height: 1280 },
  { width: 1080, height: 1080 },
  { width: 1920, height: 1080 },
];
const TEXT = "Ngay lập tức, chiếc xe thứ hai lao tới húc sập cổng chính theo lệnh của trưởng xe Toàn, mở đường cho cả đoàn tiến vào bên trong dinh.";

describe("chữ và dấu hiệu không đè nhau quanh nhân vật", () => {
  for (const f of FRAMES)
    for (const pos of ["top", "middle", "bottom"] as const)
      for (const size of [0.8, 1, 1.1, 1.4])
        for (const len of [12, 60, 120, TEXT.length])
          it(`${f.width}x${f.height} ${pos} cỡ ${size} ${len} ký tự`, () => {
            const u = Math.min(f.width, f.height) / 1080;
            const fit = fitSubtitle(TEXT.slice(0, len), pos, 70 * u * size, f, 70 * u, 18 * u);
            const fig = figureBox(f);
            // chữ nằm trọn vùng trống
            expect(fit.bottom).toBeLessThanOrEqual(fit.limit + 0.5);
            if (fit.place === "top") expect(fit.bottom).toBeLessThan(fig.top);
            else if (fit.place === "bottom") expect(fit.top).toBeGreaterThan(fig.feet);
            else expect(fit.lines).toBeLessThanOrEqual(2); // dải chữ có nền ở khung vuông / ngang
            // dấu "?" (ngang tầm đầu) và mọi dấu hiệu bị cắt dưới trần -> không chạm chữ phía trên
            const v = stageView(f);
            const ceilingPx = v.toPx(marksCeilingSvg(f));
            if (fit.place === "top") expect(ceilingPx).toBeGreaterThanOrEqual(fit.bottom);
            const headY = FLOOR + 20 - 560 * 1.05;
            const qTop = v.toPx(headY + 60 - 10 - 150 * 0.75);
            expect(qTop).toBeGreaterThanOrEqual(ceilingPx - 0.5);
            const qBottom = v.toPx(headY + 60 + 10);
            if (fit.place !== "top") expect(qBottom).toBeLessThan(fit.top);
          });
});
