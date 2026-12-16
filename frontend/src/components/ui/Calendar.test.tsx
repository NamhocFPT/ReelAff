import { render, screen } from "@testing-library/react";

import { Calendar, monthWeeks } from "./Calendar";

describe("Calendar", () => {
  it("tháng 12/2026 bắt đầu Thứ 3 và có 5 tuần", () => {
    const weeks = monthWeeks(2026, 11);
    expect(weeks).toHaveLength(5);
    expect(weeks[0]).toEqual([null, 1, 2, 3, 4, 5, 6]);
    expect(weeks[4]).toEqual([28, 29, 30, 31, null, null, null]);
  });

  it("tô tuần hiện tại và đánh dấu ngày có lịch đăng", () => {
    render(<Calendar year={2026} month={11} today={16} marked={["2026-12-16", "2026-12-02"]} />);
    const days = screen.getAllByTestId("current-week-day").map((el) => el.textContent?.trim());
    expect(days).toEqual(["14", "15", "16", "17", "18", "19", "20"]);
    expect(screen.getAllByLabelText("có lịch đăng")).toHaveLength(2);
  });
});
