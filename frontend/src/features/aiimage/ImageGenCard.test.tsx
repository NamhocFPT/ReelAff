import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";

import { routeFetch } from "@/test/fixtures";

import { ImageGenCard } from "./ImageGenCard";

afterEach(() => vi.unstubAllGlobals());

const budget = { spent_vnd: 0, cap_vnd: 200000, hard_stop: false, over: false, warning: false };
const options = {
  connected: true,
  kinds: [
    { id: "background", label: "Cảnh nền", aspect: "9:16" },
    { id: "cover", label: "Ảnh bìa", aspect: "9:16" },
    { id: "character", label: "Nhân vật", aspect: "1:1" },
  ],
  model: "gemini-3.1-flash-image",
  vnd_per_image: 1750,
  budget,
};

it("tạo ảnh nhân vật, hiện ảnh vừa tạo và chi phí tháng", async () => {
  const onCreated = vi.fn();
  const f = routeFetch({
    "GET /api/images/options": options,
    "POST /api/images/generate": { asset: { id: 9, kind: "character", title: "Nhân vật AI: mèo", url: "/api/stock/files/gemini-character-0123abcd.png", width: 1024, height: 1024 }, vnd: 1750, budget: { ...budget, spent_vnd: 1750 } },
  });
  render(<ImageGenCard onCreated={onCreated} />);
  expect(await screen.findByRole("button", { name: /Tạo ảnh · khoảng 1\.750đ/ })).toBeDisabled();
  await userEvent.click(screen.getByRole("radio", { name: /Nhân vật/ }));
  await userEvent.type(screen.getByLabelText("Mô tả ảnh"), "chú mèo đầu bếp");
  await userEvent.click(screen.getByRole("button", { name: /Tạo ảnh/ }));
  await waitFor(() => expect(screen.getByRole("img", { name: "Nhân vật AI: mèo" })).toBeInTheDocument());
  expect(screen.getByText(/1\.750đ \/ 200\.000đ/)).toBeInTheDocument();
  const body = JSON.parse(String(f.mock.calls.find(([u, i]) => String(u).endsWith("/api/images/generate") && i?.method === "POST")?.[1]?.body));
  expect(body).toEqual({ kind: "character", description: "chú mèo đầu bếp" });
  expect(onCreated).toHaveBeenCalled();
});

it("báo rõ khi dự án chưa bật thanh toán", async () => {
  routeFetch({
    "GET /api/images/options": options,
    "POST /api/images/generate": { __status: 402, body: { detail: "Tạo ảnh Gemini cần bật thanh toán (billing)" } },
  });
  render(<ImageGenCard />);
  await userEvent.type(await screen.findByLabelText("Mô tả ảnh"), "bãi biển hoàng hôn");
  await userEvent.click(screen.getByRole("button", { name: /Tạo ảnh/ }));
  expect(await screen.findByText(/Tạo ảnh Gemini cần bật thanh toán/)).toBeInTheDocument();
});
