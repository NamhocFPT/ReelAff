import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { TextField } from "./Form";

describe("TextField mật khẩu", () => {
  it("bấm con mắt để hiện rồi ẩn mật khẩu", async () => {
    render(<TextField label="Mật khẩu" name="password" type="password" />);
    const input = screen.getByLabelText("Mật khẩu");
    await userEvent.type(input, "Bimat123");
    expect(input).toHaveAttribute("type", "password");

    await userEvent.click(screen.getByRole("button", { name: "Hiện mật khẩu" }));
    expect(input).toHaveAttribute("type", "text");
    expect(input).toHaveValue("Bimat123");

    await userEvent.click(screen.getByRole("button", { name: "Ẩn mật khẩu" }));
    expect(input).toHaveAttribute("type", "password");
  });

  it("bấm con mắt không gửi form", async () => {
    const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <TextField label="Secret" name="secret" type="password" />
      </form>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Hiện secret" }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Ẩn secret" })).toHaveAttribute("aria-pressed", "true");
  });

  it("ô thường không có nút con mắt", () => {
    render(<TextField label="Email" name="email" type="email" />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
