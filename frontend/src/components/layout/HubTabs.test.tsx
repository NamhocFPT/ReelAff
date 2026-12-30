import { render, screen } from "@testing-library/react";
import { vi } from "vitest";

let path = "/trends";
vi.mock("next/navigation", () => ({ usePathname: () => path }));

import { HubTabs } from "./HubTabs";

it("hiện thẻ của mục Bắt trend, đánh dấu thẻ đang mở", () => {
  render(<HubTabs />);
  const names = screen.getAllByRole("link").map((a) => a.textContent);
  expect(names).toEqual(["Xu hướng", "Nghiên cứu"]);
  expect(screen.getByRole("link", { name: "Xu hướng" })).toHaveAttribute("aria-current", "page");
});

it("không hiện ở trang video lẻ", () => {
  path = "/videos/12";
  const { container } = render(<HubTabs />);
  expect(container).toBeEmptyDOMElement();
});

it("Xưởng sản xuất gồm cả Ý tưởng", () => {
  path = "/ideas";
  render(<HubTabs />);
  expect(screen.getAllByRole("link").map((a) => a.textContent)).toEqual(["Bảng sản xuất", "Ý tưởng", "Kho video", "Hàng đợi đăng", "Lái tự động"]);
  expect(screen.getByRole("link", { name: "Ý tưởng" })).toHaveAttribute("aria-current", "page");
});
