import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ui/Toast";
import type { AssetItem, AssetLibraryData } from "@/lib/types";
import { routeFetch } from "@/test/fixtures";
import { AssetLibrary } from "./AssetLibrary";

afterEach(() => vi.unstubAllGlobals());

const base = { thumb: null, url: null, link: null, created_at: "2026-12-28T00:00:00Z", tags: [], favorite: false, use_count: 0, meta: {} };
const ITEMS: AssetItem[] = [
  { ...base, kind: "stock", kind_label: "Cảnh nền", ref: "7", title: "bãi biển", subtitle: "Lan / Pexels", url: "/api/stock/files/p.mp4", meta: { media: "video", width: 1080, height: 1920, duration: 12 } },
  { ...base, kind: "video", kind_label: "Video", ref: "3", title: "Review bình nước", subtitle: "Nháp", link: "/videos/3", meta: { status: "draft", archived: false } },
  { ...base, kind: "product_image", kind_label: "Ảnh sản phẩm", ref: "1:a.jpg", title: "Bình giữ nhiệt", subtitle: "Ảnh bạn tải lên", thumb: "/x.jpg", tags: ["mùa hè"] },
];
const DATA: AssetLibraryData = {
  items: ITEMS,
  total: 3,
  counts: { video: 1, product_image: 1, stock: 1, music: 0, character: 0, reference: 0 },
  kinds: [
    { id: "video", label: "Video" },
    { id: "product_image", label: "Ảnh sản phẩm" },
    { id: "stock", label: "Cảnh nền" },
  ],
  tags: [{ tag: "mùa hè", count: 1 }],
};

function setup() {
  const fetch = routeFetch({
    "GET /api/assets": DATA,
    "PUT /api/assets/stock/7": { tags: ["biển"], favorite: true },
    "GET /api/videos/3/storyboard": { video: { id: 3 }, scenes: [{ id: 41, position: 0, caption: "Mở đầu", narration: "Xin chào" }] },
    "POST /api/assets/stock/7/use": { ok: true },
  });
  render(
    <ToastProvider>
      <AssetLibrary />
    </ToastProvider>,
  );
  return fetch;
}

it("lọc theo loại, nhãn, tìm không dấu", async () => {
  setup();
  const grid = await screen.findByRole("list", { name: "Tài nguyên" });
  expect(grid.children).toHaveLength(3);
  await userEvent.click(screen.getByRole("button", { name: "Cảnh nền 1" }));
  expect(grid.children).toHaveLength(1);
  await userEvent.click(screen.getByRole("button", { name: /Tất cả/ }));
  await userEvent.click(screen.getByRole("button", { name: "#mùa hè · 1" }));
  expect(screen.getByText("Bình giữ nhiệt")).toBeInTheDocument();
  expect(screen.queryByText("bãi biển")).toBeNull();
  await userEvent.click(screen.getByRole("button", { name: "#mùa hè · 1" }));
  await userEvent.type(screen.getByLabelText("Tìm tài nguyên"), "bai bien");
  expect(screen.getByRole("list", { name: "Tài nguyên" }).children).toHaveLength(1);
});

it("yêu thích, sửa nhãn và dùng cảnh nền cho một cảnh của video nháp", async () => {
  const fetch = setup();
  await userEvent.click(await screen.findByRole("button", { name: "Yêu thích bãi biển" }));
  await waitFor(() => expect(screen.getByRole("button", { name: "Bỏ yêu thích bãi biển" })).toBeInTheDocument());
  const put = fetch.mock.calls.find(([u, i]) => String(u).includes("/api/assets/stock/7") && i?.method === "PUT");
  expect(JSON.parse(String(put?.[1]?.body))).toEqual({ tags: [], favorite: true });
  await userEvent.click(screen.getByRole("button", { name: "Dùng cho cảnh" }));
  expect(await screen.findByRole("option", { name: /Cảnh 1: Mở đầu/ })).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Đặt làm nền" }));
  await waitFor(() => expect(fetch.mock.calls.some(([u]) => String(u).endsWith("/api/assets/stock/7/use"))).toBe(true));
  const use = fetch.mock.calls.find(([u]) => String(u).endsWith("/api/assets/stock/7/use"));
  expect(JSON.parse(String(use?.[1]?.body))).toEqual({ scene_id: 41 });
});
