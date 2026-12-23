import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach } from "vitest";

import type { Onboarding } from "@/lib/types";

import { ONBOARDING_KEY, OnboardingChecklist, setOnboardingDismissed } from "./OnboardingChecklist";

afterEach(() => window.localStorage.clear());

const DATA: Onboarding = {
  items: [
    { key: "account", label: "Tạo tài khoản", done: true, optional: false, href: "/settings", hint: "" },
    { key: "facebook", label: "Kết nối Fanpage", done: false, optional: false, href: "/settings#facebook", hint: "" },
    { key: "shopee", label: "Kết nối Shopee", done: false, optional: true, href: "/settings#shopee", hint: "" },
  ],
  done_required: 1,
  total_required: 2,
  complete: false,
};

describe("OnboardingChecklist", () => {
  it("hiện việc cần làm, đánh dấu tuỳ chọn và nhớ khi ẩn", async () => {
    const { unmount } = render(<OnboardingChecklist load={async () => DATA} />);
    expect(await screen.findByText("Còn 1 bước bắt buộc để tự đăng Reels.", { exact: false })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Kết nối Fanpage — chưa xong/ })).toHaveAttribute("href", "/settings#facebook");
    expect(screen.getByRole("link", { name: /Tạo tài khoản — đã xong/ })).toBeInTheDocument();
    expect(screen.getByText("(tuỳ chọn)")).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "Tiến độ bắt đầu" })).toHaveAttribute("aria-valuenow", "33");
    await userEvent.click(screen.getByRole("button", { name: "Ẩn danh sách bắt đầu" }));
    expect(screen.queryByText("Bắt đầu với ReelAff")).not.toBeInTheDocument();
    expect(window.localStorage.getItem(ONBOARDING_KEY)).toBe("1");
    unmount();
    render(<OnboardingChecklist load={async () => DATA} />);
    expect(screen.queryByText("Bắt đầu với ReelAff")).not.toBeInTheDocument();
  });

  it("hiện lại được từ trang Hướng dẫn", async () => {
    setOnboardingDismissed(true);
    render(<OnboardingChecklist load={async () => DATA} />);
    expect(screen.queryByText("Bắt đầu với ReelAff")).not.toBeInTheDocument();
    setOnboardingDismissed(false);
    expect(await screen.findByText("Bắt đầu với ReelAff")).toBeInTheDocument();
  });
});
