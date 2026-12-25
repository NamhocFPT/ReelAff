import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ActingCatalog } from "@/lib/types";
import { routeFetch } from "@/test/fixtures";

import { ActingPicker, resetActingCatalog } from "./ActingPicker";

const CATALOG: ActingCatalog = {
  actions: [
    { id: "sunbathe", label: "Nằm phơi nắng", emoji: "🌞", stage: "beach", props: ["sun"], motion: "lie", particles: "sun_rays", product: false },
    { id: "lift", label: "Tập tạ", emoji: "🏋️", stage: "gym", props: ["dumbbell"], motion: "lift", particles: "sweat", product: false },
    { id: "unbox", label: "Mở hộp sản phẩm", emoji: "📦", stage: "living_room", props: ["gift"], motion: "bounce", particles: "sparkles", product: true },
  ],
  stages: [
    { id: "beach", label: "Bãi biển" },
    { id: "gym", label: "Phòng gym" },
    { id: "living_room", label: "Phòng khách" },
  ],
  props: ["sun", "dumbbell", "gift"],
  cameras: ["zoom_in"],
};

beforeEach(() => resetActingCatalog());
afterEach(() => vi.unstubAllGlobals());

describe("ActingPicker", () => {
  it("shows the current action and lets the user search and pick another", async () => {
    vi.stubGlobal("fetch", routeFetch({ "GET /api/acting/catalog": CATALOG }));
    const onChange = vi.fn();
    render(<ActingPicker sceneId={4} acting={{ action: "lift" }} disabled={false} productScene={false} onChange={onChange} />);
    expect(await screen.findByText("Tập tạ")).toBeInTheDocument();
    expect(screen.getByText(/Phòng gym/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /Đổi hoạt cảnh/ }));
    await userEvent.type(screen.getByRole("textbox", { name: "Tìm hoạt cảnh" }), "nắng");
    expect(screen.queryByRole("button", { name: /Mở hộp/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Nằm phơi nắng/ }));
    expect(onChange).toHaveBeenCalledWith({ action: "sunbathe", camera: "zoom_in" });
  });

  it("re-suggests from the server and can turn acting off", async () => {
    const fetch = routeFetch({ "GET /api/acting/catalog": CATALOG, "POST /api/scenes/4/acting/suggest": { action: "sunbathe", camera: "zoom_in" } });
    vi.stubGlobal("fetch", fetch);
    const onChange = vi.fn();
    render(<ActingPicker sceneId={4} acting={{ action: "lift" }} disabled={false} productScene={false} onChange={onChange} />);
    await screen.findByText("Tập tạ");
    await userEvent.click(screen.getByRole("button", { name: /Gợi ý lại/ }));
    await waitFor(() => expect(onChange).toHaveBeenCalledWith({ action: "sunbathe", camera: "zoom_in" }));
    await userEvent.click(screen.getByRole("button", { name: "Tắt" }));
    expect(onChange).toHaveBeenLastCalledWith(null);
  });

  it("lists product actions first on a product scene", async () => {
    vi.stubGlobal("fetch", routeFetch({ "GET /api/acting/catalog": CATALOG }));
    render(<ActingPicker sceneId={4} acting={null} disabled={false} productScene onChange={vi.fn()} />);
    expect(screen.getByText(/Đứng nói/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Thêm hoạt cảnh/ }));
    const options = await screen.findAllByRole("button", { pressed: false });
    expect(options[0]).toHaveTextContent("Mở hộp sản phẩm");
  });
});
