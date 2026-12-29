import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@/components/ui/Toast";
import { ConnectionsProvider } from "@/features/connections/ConnectionsProvider";
import { ConnectionBanner, HealthBadge } from "@/features/connections/ConnectionStatus";
import { checkResult, failedCheck, integration, mockFetch } from "@/test/fixtures";

import { IntegrationCard, validateCredentials } from "./IntegrationCard";
import { needsRecheck } from "./SettingsView";

afterEach(() => vi.unstubAllGlobals());

const connected = (over = {}) =>
  integration({ connected: true, source: "account", public_id: "123456", secret_masked: "••••9876", ...over });

function renderCard(it = integration(), onChange = vi.fn()) {
  render(
    <ToastProvider>
      <IntegrationCard integration={it} onChange={onChange} />
    </ToastProvider>,
  );
  return onChange;
}

const badge = () => screen.getAllByTestId("health-badge")[0];

describe("HealthBadge", () => {
  it.each([
    ["missing", "Chưa kết nối"],
    ["unchecked", "Chưa kiểm tra"],
    ["checking", "Đang kiểm tra…"],
    ["ok", "Đã kết nối"],
    ["warning", "Cần chú ý"],
    ["error", "Lỗi kết nối"],
  ] as const)("trạng thái %s hiển thị “%s”", (health, label) => {
    render(<HealthBadge health={health} />);
    expect(screen.getByTestId("health-badge")).toHaveTextContent(label);
  });
});

describe("IntegrationCard", () => {
  it("đã kết nối: badge xanh, che secret, chi tiết lần kiểm tra cuối", () => {
    renderCard(connected({ last_check: checkResult() }));
    expect(badge()).toHaveAttribute("data-health", "ok");
    expect(screen.getByTestId("secret-masked")).toHaveTextContent("••••9876");
    const panel = screen.getByTestId("check-result");
    expect(panel).toHaveAttribute("data-status", "ok");
    expect(within(panel).getByText("Bình giữ nhiệt 500ml")).toBeInTheDocument();
    expect(within(panel).getByText(/210 ms/)).toBeInTheDocument();
  });

  it("lỗi: badge đỏ, cách khắc phục và chi tiết kỹ thuật thu gọn", () => {
    renderCard(connected({ last_check: failedCheck() }));
    expect(badge()).toHaveAttribute("data-health", "error");
    expect(screen.getByText("Sai App ID hoặc Secret")).toBeInTheDocument();
    expect(screen.getByText(/Cách khắc phục/)).toBeInTheDocument();
    expect(screen.getByText("Chi tiết kỹ thuật")).toBeInTheDocument();
    expect(screen.getByText(/invalid_credentials/)).toBeInTheDocument();
  });

  it("chưa kiểm tra lần nào: badge vàng", () => {
    renderCard(connected());
    expect(badge()).toHaveAttribute("data-health", "unchecked");
    expect(screen.getByText("Chưa kiểm tra", { selector: "dd" })).toBeInTheDocument();
  });

  it("kiểm tra trước khi lưu: khoá đúng thì lưu và báo thành công", async () => {
    const saved = connected({ last_check: checkResult() });
    const f = mockFetch({ body: { saved: true, result: checkResult(), integration: saved } });
    vi.stubGlobal("fetch", f);
    const onChange = renderCard();
    expect(badge()).toHaveAttribute("data-health", "missing");

    await userEvent.type(screen.getByLabelText("App ID"), " 123456 ");
    await userEvent.type(screen.getByLabelText("Secret"), "shopee-secret-9876");
    await userEvent.click(screen.getByRole("button", { name: "Kiểm tra & lưu" }));

    expect(JSON.parse(f.mock.calls[0][1]!.body as string)).toEqual({
      public_id: "123456",
      secret: "shopee-secret-9876",
      force: false,
    });
    expect(onChange).toHaveBeenCalledWith(saved);
    expect(await screen.findByRole("status")).toHaveTextContent("Kết nối Shopee Affiliate thành công");
  });

  it("khoá sai: không lưu, hiện lỗi + nút “Vẫn lưu khoá này”", async () => {
    const f = mockFetch(
      { body: { saved: false, result: failedCheck(), integration: integration() } },
      { body: { saved: true, result: failedCheck(), integration: connected({ last_check: failedCheck() }) } },
    );
    vi.stubGlobal("fetch", f);
    const onChange = renderCard();
    await userEvent.type(screen.getByLabelText("App ID"), "123456");
    await userEvent.type(screen.getByLabelText("Secret"), "sai-secret-123");
    await userEvent.click(screen.getByRole("button", { name: "Kiểm tra & lưu" }));

    expect(onChange).not.toHaveBeenCalled();
    expect(badge()).toHaveAttribute("data-health", "error");
    expect(screen.getByRole("alert")).toHaveTextContent("Sai App ID hoặc Secret");
    await userEvent.click(screen.getByRole("button", { name: "Vẫn lưu khoá này" }));
    expect(JSON.parse(f.mock.calls[1][1]!.body as string).force).toBe(true);
    expect(onChange).toHaveBeenCalled();
  });

  it("kiểm tra dữ liệu ngay trên trình duyệt, không gọi API", async () => {
    const f = mockFetch({ body: null });
    vi.stubGlobal("fetch", f);
    renderCard();
    await userEvent.type(screen.getByLabelText("App ID"), "12a");
    await userEvent.type(screen.getByLabelText("Secret"), "12345678");
    await userEvent.click(screen.getByRole("button", { name: "Kiểm tra & lưu" }));
    expect(screen.getByText(/ID chỉ gồm chữ số/)).toBeInTheDocument();
    expect(f).not.toHaveBeenCalled();
  });

  it("nút kiểm tra bị khoá và hiện “Đang kiểm tra…” trong lúc chờ", async () => {
    let resolve: (r: Response) => void = () => {};
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>((r) => (resolve = r))));
    renderCard(connected({ last_check: checkResult() }));
    await userEvent.click(screen.getByRole("button", { name: "Kiểm tra kết nối" }));
    expect(screen.getByRole("button", { name: "Đang kiểm tra…" })).toBeDisabled();
    expect(badge()).toHaveAttribute("data-health", "checking");
    await act(async () =>
      resolve(
        new Response(JSON.stringify({ result: checkResult(), integration: connected({ last_check: checkResult() }) }), {
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );
    expect(screen.getByRole("button", { name: "Kiểm tra kết nối" })).toBeEnabled();
  });
});

describe("validateCredentials / needsRecheck", () => {
  it("báo lỗi dễ hiểu", () => {
    expect(validateCredentials("", "x")).toBe("Vui lòng nhập ID");
    expect(validateCredentials("123", "có cách 123")).toMatch(/khoảng trắng/);
    expect(validateCredentials("123", "short")).toMatch(/quá ngắn/);
    expect(validateCredentials("123456", "abcdefgh")).toBeNull();
  });

  it("tự kiểm tra lại khi lần cuối quá 24 giờ", () => {
    const now = Date.parse("2026-12-17T10:00:00Z");
    expect(needsRecheck(connected(), now)).toBe(true);
    expect(needsRecheck(connected({ last_check: checkResult({ checked_at: "2026-12-16T09:00:00Z" }) }), now)).toBe(true);
    expect(needsRecheck(connected({ last_check: checkResult({ checked_at: "2026-12-17T08:00:00Z" }) }), now)).toBe(false);
    expect(needsRecheck(integration(), now)).toBe(false);
    expect(needsRecheck(connected({ source: "env" }), now)).toBe(false);
    // khoá AI tính tiền: không tự kiểm khi mở trang
    expect(needsRecheck(connected({ provider: "gemini" }), now)).toBe(false);
  });
});

describe("ConnectionBanner", () => {
  it("không có dữ liệu kết nối thì không hiện", () => {
    const { container } = render(<ConnectionBanner providers={["shopee"]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("Shopee lỗi kết nối → banner đỏ dẫn tới Cài đặt", async () => {
    vi.stubGlobal("fetch", mockFetch({ body: [connected({ last_check: failedCheck() })] }));
    render(
      <ConnectionsProvider>
        <ConnectionBanner providers={["shopee"]} />
      </ConnectionsProvider>,
    );
    expect(await screen.findByText(/đang lỗi kết nối/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Mở Cài đặt" })).toHaveAttribute("href", "/settings?tab=connections");
  });
});


describe("Kho cảnh nền (chỉ cần API key)", () => {
  it("không hỏi ID, gửi key với ID trống", async () => {
    expect(validateCredentials("", "pexels-key-1234", true)).toBeNull();
    expect(validateCredentials("", "pexels-key-1234")).toMatch(/ID/);
    const fetch = mockFetch({
      body: {
        saved: true,
        result: checkResult({ message: "Kết nối Pexels thành công" }),
        integration: integration({ provider: "pexels", connected: true, source: "account", public_id: "", secret_masked: "••••1234" }),
      },
    });
    const onChange = renderCard(integration({ provider: "pexels" }));
    expect(screen.queryByLabelText(/ID/)).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("API key"), "pexels-key-1234");
    await userEvent.click(screen.getByRole("button", { name: "Kiểm tra & lưu" }));
    await act(async () => {});
    expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toMatchObject({ public_id: "", secret: "pexels-key-1234" });
    expect(onChange).toHaveBeenCalled();
  });
});
