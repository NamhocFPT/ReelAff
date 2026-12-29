import { render, screen } from "@testing-library/react";
import { vi } from "vitest";

let path = "/trends";
vi.mock("next/navigation", () => ({ usePathname: () => path }));

import { HubTabs } from "./HubTabs";

it("hiện thẻ của mục Tạo video, đánh dấu thẻ đang mở", () => {
  render(<HubTabs />);
  const names = screen.getAllByRole("link").map((a) => a.textContent);
  expect(names).toEqual(["Tạo video", "Video mẫu", "Xu hướng", "Nghiên cứu", "Ý tưởng"]);
  expect(screen.getByRole("link", { name: "Xu hướng" })).toHaveAttribute("aria-current", "page");
});

it("không hiện ở trang video lẻ", () => {
  path = "/videos/12";
  const { container } = render(<HubTabs />);
  expect(container).toBeEmptyDOMElement();
});
