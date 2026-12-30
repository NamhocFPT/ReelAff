import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { Mascot } from "./Mascot";

describe("Mascot", () => {
  it("hiển thị nút tương tác với 2 lớp ảnh sprite và phản ứng khi bấm", async () => {
    render(
      <Mascot
        directions="/mascots/me-directions.webp"
        reactions="/mascots/me-reactions.webp"
        size={84}
        label="mascot cá nhân"
      />,
    );
    const btn = screen.getByRole("button", { name: "Boop the mascot cá nhân" });
    expect(btn).toBeInTheDocument();
    const layers = btn.querySelectorAll("span > span");
    expect(layers).toHaveLength(2);
    expect(layers[0]).toHaveStyle({ opacity: "1" });
    expect(layers[1]).toHaveStyle({ opacity: "0" });
    await userEvent.click(btn);
    expect(layers[0]).toHaveStyle({ opacity: "0" });
    expect(layers[1]).toHaveStyle({ opacity: "1" });
  });
});
