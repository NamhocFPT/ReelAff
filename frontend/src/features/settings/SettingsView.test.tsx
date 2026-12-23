import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, vi } from "vitest";

import { ToastProvider } from "@/components/ui/Toast";
import { DEFAULT_BRAND } from "@/features/brand/BrandKitCard";
import { DEFAULT_CHANNEL } from "@/features/brand/ChannelProfileCard";
import { ConnectionsProvider } from "@/features/connections/ConnectionsProvider";
import type { Onboarding } from "@/lib/types";
import { integration, routeFetch } from "@/test/fixtures";

const replace = vi.fn();
let search = new URLSearchParams();
vi.mock("next/navigation", () => ({
  useSearchParams: () => search,
  useRouter: () => ({ replace, push: vi.fn() }),
  usePathname: () => "/settings",
}));
vi.mock("@/features/auth/AuthProvider", () => ({
  useAuth: () => ({ user: { id: 1, name: "An Nguyễn", email: "an@example.com" }, setUser: vi.fn() }),
}));

import { resolveSection, searchSections, settingsHref } from "./sections";
import { SettingsView } from "./SettingsView";

afterEach(() => {
  vi.unstubAllGlobals();
  replace.mockClear();
  search = new URLSearchParams();
  window.location.hash = "";
});

describe("mục cài đặt", () => {
  it("link thẳng tới mục, giữ link cũ", () => {
    expect(settingsHref("facebook")).toBe("/settings?tab=connections#facebook");
    expect(resolveSection("#kenh")?.id).toBe("channel");
    expect(resolveSection("#ai")?.tab).toBe("connections");
    expect(resolveSection("#stock")?.tab).toBe("video");
    expect(resolveSection("#khong-co")).toBeUndefined();
  });

  it("tìm không cần dấu, theo từ khoá", () => {
    expect(searchSections("token").map((s) => s.id)).toContain("facebook");
    expect(searchSections("mat khau").map((s) => s.id)).toEqual(["password"]);
    expect(searchSections("mau")[0].id).toBe("brand-kit");
    expect(searchSections("")).toEqual([]);
  });
});

const ONBOARD: Onboarding = {
  items: [
    { key: "account", label: "Tạo tài khoản", done: true, optional: false, href: "/settings?tab=account#profile", hint: "" },
    { key: "channel", label: "Hồ sơ kênh", done: true, optional: false, href: "/settings?tab=brand#channel", hint: "" },
    { key: "facebook", label: "Kết nối Fanpage", done: false, optional: false, href: "/settings?tab=connections#facebook", hint: "" },
    { key: "shopee", label: "Kết nối Shopee", done: false, optional: true, href: "/settings?tab=connections#shopee", hint: "" },
  ],
  done_required: 2,
  total_required: 3,
  complete: false,
};

const routes = () =>
  routeFetch({
    "GET /api/integrations": ["shopee", "facebook", "anthropic", "pexels", "pixabay"].map((p) => integration({ provider: p as never })),
    "GET /api/onboarding": ONBOARD,
    "GET /api/brand/channel": { ...DEFAULT_CHANNEL, saved: true },
    "GET /api/brand": DEFAULT_BRAND,
    "GET /api/voices": ["Thùy Dung"],
    "GET /api/queue": {
      paused: false, posts_per_day: 2, min_gap_hours: 3, hard_cap: 3, today: { used: 0, limit: 2 },
      facebook: { connected: false, name: "", status: null }, timezone: "Asia/Ho_Chi_Minh", suggested_slots: [],
      review: [], ready: [], scheduled: [], published: [], failed: [],
    },
    "PUT /api/queue/settings": { paused: false, posts_per_day: 3, min_gap_hours: 3 },
  });

const view = () =>
  render(
    <ToastProvider>
      <ConnectionsProvider>
        <SettingsView />
      </ConnectionsProvider>
    </ToastProvider>,
  );

describe("SettingsView", () => {
  it("6 nhóm, mức độ sẵn sàng, bấm tab đổi URL", async () => {
    routes();
    view();
    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((t) => t.textContent?.replace(/(Tên|Hồ sơ kênh,|Fanpage,|Số Reel|Kho cảnh|Nơi lưu).*/, ""))).toEqual([
      "Tài khoản",
      "Kênh & thương hiệu",
      "Kết nối",
      "Đăng bài",
      "Video",
      "Dữ liệu",
    ]);
    expect(await screen.findByText("· 1/2 việc bắt buộc")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Kết nối Fanpage — chưa xong/ })).toHaveAttribute("href", "/settings?tab=connections#facebook");
    expect(screen.getByRole("tab", { name: /Tài khoản/ })).toHaveAttribute("aria-selected", "true");
    await userEvent.click(screen.getByRole("tab", { name: /Kết nối/ }));
    expect(replace).toHaveBeenCalledWith("/settings?tab=connections", { scroll: false });
    const panel = screen.getByRole("tabpanel", { name: /Kết nối/ });
    expect((await within(panel).findAllByText("Fanpage Facebook")).length).toBeGreaterThan(0);
    expect(within(panel).getAllByRole("link", { name: /Mở trang lấy khoá/ })[0]).toHaveAttribute("href", "https://developers.facebook.com/tools/explorer/");
  });

  it("mở đúng tab từ ?tab= và từ link cũ #mục", async () => {
    routes();
    search = new URLSearchParams("tab=video");
    const { unmount } = view();
    expect(screen.getByRole("tab", { name: /Video/ })).toHaveAttribute("aria-selected", "true");
    unmount();
    search = new URLSearchParams();
    window.location.hash = "#kenh";
    view();
    expect(screen.getByRole("tab", { name: /Kênh & thương hiệu/ })).toHaveAttribute("aria-selected", "true");
  });

  it("tìm cài đặt rồi nhảy tới mục", async () => {
    routes();
    view();
    await userEvent.type(screen.getByRole("searchbox", { name: "Tìm trong cài đặt" }), "token");
    await userEvent.click(within(screen.getByRole("list", { name: "Kết quả tìm cài đặt" })).getByRole("button", { name: /Fanpage Facebook/ }));
    expect(screen.getByRole("tab", { name: /Kết nối/ })).toHaveAttribute("aria-selected", "true");
    expect(replace).toHaveBeenLastCalledWith("/settings?tab=connections#facebook", { scroll: false });
  });

  it("sửa chưa lưu: hiện “Chưa lưu”, chấm trên tab, chặn đóng trang; lưu xong thì hết", async () => {
    const f = routes();
    search = new URLSearchParams("tab=publishing");
    view();
    const select = await screen.findByLabelText("Tối đa Reel mỗi ngày");
    expect(screen.queryByText("Chưa lưu")).not.toBeInTheDocument();
    await userEvent.selectOptions(select, "3");
    expect(screen.getByText("Chưa lưu")).toBeInTheDocument();
    expect(within(screen.getByRole("tab", { name: /Đăng bài/ })).getByText("có thay đổi chưa lưu")).toBeInTheDocument();
    const ev = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(true);

    await userEvent.click(screen.getByRole("button", { name: "Lưu cài đặt đăng bài" }));
    await vi.waitFor(() => expect(f.mock.calls.some(([u, i]) => String(u) === "/api/queue/settings" && i?.method === "PUT")).toBe(true));
    const body = JSON.parse(String(f.mock.calls.find(([u]) => String(u) === "/api/queue/settings")![1]?.body));
    expect(body).toEqual({ posts_per_day: 3, min_gap_hours: 3, paused: false });
  });

  it("Hồ sơ kênh báo lỗi ngay dưới ô khi gõ sai", async () => {
    routes();
    search = new URLSearchParams("tab=brand");
    view();
    const closing = await screen.findByLabelText("Câu kết quen thuộc");
    await userEvent.clear(closing);
    await userEvent.type(closing, "Mua ngay www.abc.vn");
    expect(closing).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText("Không ghi link trong câu mở đầu / câu kết")).toBeInTheDocument();
    expect(screen.getAllByText("Chưa lưu").length).toBeGreaterThan(0);
    await userEvent.click(screen.getByRole("button", { name: "Bỏ thay đổi" }));
    expect(closing).toHaveValue(DEFAULT_CHANNEL.closing);
  });
});
