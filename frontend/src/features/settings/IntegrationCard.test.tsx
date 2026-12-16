import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, vi } from "vitest";

import { integration, mockFetch } from "@/test/fixtures";

import { IntegrationCard } from "./IntegrationCard";

afterEach(() => vi.unstubAllGlobals());

describe("IntegrationCard", () => {
  it("đã kết nối: chỉ hiện khoá dạng che, không có ô nhập secret", () => {
    render(
      <IntegrationCard
        integration={integration({ connected: true, source: "account", public_id: "123456", secret_masked: "••••9876", last_status: "ok" })}
        onChange={() => {}}
      />,
    );
    expect(screen.getByTestId("secret-masked")).toHaveTextContent("••••9876");
    expect(screen.queryByLabelText("Secret")).not.toBeInTheDocument();
    expect(screen.getByText(/Hoạt động/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Kiểm tra kết nối/ })).toBeInTheDocument();
  });

  it("chưa kết nối: lưu khoá rồi tự kiểm tra kết nối", async () => {
    const saved = integration({ connected: true, source: "account", public_id: "123456", secret_masked: "••••9876" });
    const f = mockFetch(
      { body: saved },
      { body: { ok: true, message: "Kết nối thành công: App 123456", integration: { ...saved, last_status: "ok" } } },
    );
    const onChange = vi.fn();
    render(<IntegrationCard integration={integration()} onChange={onChange} />);
    const secret = screen.getByLabelText("Secret");
    expect(secret).toHaveAttribute("type", "password");
    await userEvent.type(screen.getByLabelText("App ID"), "123456");
    await userEvent.type(secret, "shopee-secret-9876");
    await userEvent.click(screen.getByRole("button", { name: "Lưu & kiểm tra" }));

    expect(await screen.findByRole("status")).toHaveTextContent("Kết nối thành công");
    expect(f.mock.calls[0][0]).toBe("/api/integrations/shopee");
    expect(JSON.parse(String(f.mock.calls[0][1]?.body))).toEqual({
      public_id: "123456",
      secret: "shopee-secret-9876",
    });
    expect(f.mock.calls[1][0]).toBe("/api/integrations/shopee/check");
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ last_status: "ok" }));
  });

  it("kiểm tra thất bại thì hiện lỗi rõ ràng", async () => {
    mockFetch({
      body: { ok: false, message: "Shopee báo lỗi: Invalid Signature", integration: integration({ connected: true, last_status: "error" }) },
    });
    render(<IntegrationCard integration={integration({ connected: true, source: "account", public_id: "1", secret_masked: "••••1" })} onChange={() => {}} />);
    await userEvent.click(screen.getByRole("button", { name: /Kiểm tra kết nối/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid Signature");
  });
});
