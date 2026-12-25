import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { routeFetch } from "@/test/fixtures";

import { SceneLibrary } from "./SceneLibrary";
import { sampleScene } from "./samples";

// Trình phát Remotion cần canvas/video thật: thay bằng bản ghi props để kiểm tra
const played: Record<string, unknown>[] = [];
vi.mock("@remotion/player", () => ({
  Player: (p: { inputProps: Record<string, unknown> }) => {
    played.push(p.inputProps);
    return <div data-testid="player" />;
  },
}));

afterEach(() => {
  vi.unstubAllGlobals();
  played.length = 0;
});

describe("Thư viện cảnh", () => {
  it("cảnh mẫu hợp lệ cho từng mẫu", () => {
    expect(sampleScene("so_sanh").bullets).toHaveLength(2);
    expect(sampleScene("van_de").asset).toBe("icon");
    expect(sampleScene("hook", { caption: "Hỏi?" }).caption).toBe("Hỏi?");
  });

  it("chọn mẫu, sửa chữ mẫu và dùng màu linh vật của tài khoản", async () => {
    vi.stubGlobal(
      "fetch",
      routeFetch({
        "GET /api/brand": { mascot_name: "Vẹt Xanh", color: "#5DD39E", accent: "#F5A623", show_mascot: true },
        "GET /api/acting/catalog": {
          actions: [{ id: "sunbathe", label: "Nằm phơi nắng", emoji: "🌞", stage: "beach", props: [], motion: "lie", particles: "sun_rays", product: false }],
          stages: [{ id: "beach", label: "Bãi biển" }],
          props: [],
          cameras: [],
        },
      }),
    );
    render(<SceneLibrary />);
    expect(screen.getAllByRole("button", { pressed: false }).length).toBeGreaterThanOrEqual(6);
    await waitFor(() => expect(played.at(-1)?.mascot).toMatchObject({ color: "#5DD39E" }));
    await userEvent.click(screen.getByRole("button", { name: /Điểm nổi bật/ }));
    expect(screen.getByRole("heading", { name: "Điểm nổi bật" })).toBeInTheDocument();
    expect(screen.getByLabelText("Ý 3")).toHaveValue("Dễ rửa");
    const caption = screen.getByLabelText("Chữ mẫu");
    await userEvent.clear(caption);
    await userEvent.type(caption, "Ba lý do");
    const scenes = played.at(-1)?.scenes as { template: string; caption: string }[];
    expect(scenes[0]).toMatchObject({ template: "diem_noi_bat", caption: "Ba lý do" });
    expect(screen.getByText(/Vẹt Xanh/)).toBeInTheDocument();

    // Hoạt cảnh: chọn "Nằm phơi nắng" -> cảnh xem trước có acting
    await userEvent.click(await screen.findByRole("button", { name: /Nằm phơi nắng/ }));
    const acted = played.at(-1)?.scenes as { acting?: { action: string } }[];
    expect(acted[0].acting).toMatchObject({ action: "sunbathe" });
    expect(screen.getByRole("heading", { name: "Hoạt cảnh: Nằm phơi nắng" })).toBeInTheDocument();
  });
});
