import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@/components/ui/Toast";
import { routeFetch } from "@/test/fixtures";

import { ChannelProfileCard, DEFAULT_CHANNEL, parsePillars, validateChannel } from "./ChannelProfileCard";

afterEach(() => vi.unstubAllGlobals());

describe("Hồ sơ kênh", () => {
  it("kiểm tra câu kết, link, chủ đề", () => {
    expect(validateChannel(DEFAULT_CHANNEL)).toBeNull();
    expect(validateChannel({ ...DEFAULT_CHANNEL, closing: "Mua ngay nha" })).toMatch(/bình luận/);
    expect(validateChannel({ ...DEFAULT_CHANNEL, opening: "Xem www.abc.vn" })).toMatch(/link/);
    expect(validateChannel({ ...DEFAULT_CHANNEL, pillars: [] })).toMatch(/chủ đề/);
    expect(parsePillars(" A \nB\n\na")).toEqual(["A", "B"]);
  });

  it("tải mặc định “Vẹt Biết Hết”, sửa chủ đề và lưu", async () => {
    let sent: unknown;
    routeFetch({
      "GET /api/brand/channel": { ...DEFAULT_CHANNEL, saved: false },
      "GET /api/voices": ["Thùy Dung", "Hải Đăng"],
      "PUT /api/brand/channel": (init?: RequestInit) => {
        sent = JSON.parse(String(init?.body));
        return { ...(sent as object), saved: true };
      },
    });
    render(
      <ToastProvider>
        <ChannelProfileCard />
      </ToastProvider>,
    );
    expect(await screen.findByDisplayValue("Vẹt Biết Hết")).toBeInTheDocument();
    const pillars = screen.getByLabelText("Chủ đề nội dung");
    await userEvent.clear(pillars);
    await userEvent.type(pillars, "Vẹt soi giá{enter}Hỏi Vẹt");
    await userEvent.selectOptions(await screen.findByLabelText("Giọng đọc mặc định"), "Hải Đăng");
    await userEvent.click(screen.getByRole("button", { name: "Lưu hồ sơ kênh" }));
    await waitFor(() => expect(sent).toBeTruthy());
    expect(sent).toMatchObject({ page_name: "Vẹt Biết Hết", pillars: ["Vẹt soi giá", "Hỏi Vẹt"], default_voice: "Hải Đăng" });
    expect(sent).not.toHaveProperty("saved");
    expect(await screen.findByText("Đã lưu hồ sơ kênh")).toBeInTheDocument();
  });
});
