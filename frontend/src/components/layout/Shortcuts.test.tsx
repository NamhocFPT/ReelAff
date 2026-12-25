import { fireEvent, render, screen } from "@testing-library/react";
import { vi } from "vitest";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

import { Shortcuts } from "./Shortcuts";

describe("Shortcuts", () => {
  it("N mở Tạo video, ? hiện bảng, không bắt phím khi đang gõ", () => {
    render(
      <>
        <input aria-label="Ô gõ" />
        <Shortcuts />
      </>,
    );
    fireEvent.keyDown(window, { key: "n" });
    expect(push).toHaveBeenCalledWith("/create");
    fireEvent.keyDown(screen.getByLabelText("Ô gõ"), { key: "b" });
    expect(push).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(window, { key: "?" });
    expect(screen.getByRole("dialog", { name: "Phím tắt" })).toHaveTextContent("Tạo hàng loạt");
    fireEvent.keyDown(window, { key: "b" }); // bảng đang mở: không điều hướng
    expect(push).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
