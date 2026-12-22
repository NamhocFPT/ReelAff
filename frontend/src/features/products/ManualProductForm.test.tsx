import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, vi } from "vitest";

import { mockFetch, product } from "@/test/fixtures";

import { checkFiles, ManualProductForm } from "./ManualProductForm";

afterEach(() => vi.unstubAllGlobals());

const file = (name: string, type: string, size = 10) => new File([new Uint8Array(size)], name, { type });

describe("checkFiles", () => {
  it("lọc loại file, dung lượng và số lượng", () => {
    const { ok, errors } = checkFiles(
      [file("a.png", "image/png"), file("b.gif", "image/gif"), file("c.jpg", "image/jpeg", 6 * 1024 * 1024), file("d.webp", "image/webp")],
      8,
    );
    expect(ok.map((f) => f.name)).toEqual(["a.png", "d.webp"]);
    expect(errors).toEqual([expect.stringMatching(/b\.gif: chỉ nhận/), expect.stringMatching(/c\.jpg: ảnh quá lớn/)]);
    expect(checkFiles([file("e.png", "image/png")], 10).errors[0]).toMatch(/tối đa 10 ảnh/);
  });
});

describe("ManualProductForm", () => {
  it("tạo sản phẩm rồi tải ảnh lên", async () => {
    const created = product(5, { name: "Quạt mini" });
    const withImg = { ...created, images: [{ name: "img-aaaaaaaaaaaa.png", url: "/api/products/5/images/img-aaaaaaaaaaaa.png" }] };
    const f = mockFetch({ status: 201, body: created }, { status: 201, body: { product: withImg, errors: [] } });
    const onSaved = vi.fn();
    render(<ManualProductForm onSaved={onSaved} />);
    await userEvent.type(screen.getByLabelText(/Tên sản phẩm/), "Quạt mini");
    await userEvent.type(screen.getByLabelText(/Giá/), "129000");
    await userEvent.upload(screen.getByLabelText("Chọn ảnh sản phẩm"), [file("a.png", "image/png")]);
    expect(screen.getByText("a.png")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Thêm sản phẩm" }));
    await vi.waitFor(() => expect(onSaved).toHaveBeenCalledWith(withImg));
    const [url1, init1] = f.mock.calls[0];
    expect(url1).toBe("/api/products/manual");
    expect(JSON.parse(String(init1!.body))).toMatchObject({ name: "Quạt mini", price: 129000, product_link: null });
    const [url2, init2] = f.mock.calls[1];
    expect(url2).toBe("/api/products/5/images");
    expect(init2!.body).toBeInstanceOf(FormData);
    expect((init2!.body as FormData).getAll("files")).toHaveLength(1);
  });

  it("hiện lỗi ảnh máy chủ trả về và không đóng form", async () => {
    const p = product(5);
    mockFetch({ body: p }, { status: 201, body: { product: p, errors: ["x.png: Chỉ nhận ảnh JPG, PNG hoặc WEBP"] } });
    const onDone = vi.fn();
    render(<ManualProductForm product={p} onSaved={() => undefined} onDone={onDone} />);
    await userEvent.upload(screen.getByLabelText("Chọn ảnh sản phẩm"), [file("x.png", "image/png")]);
    await userEvent.click(screen.getByRole("button", { name: "Lưu thay đổi" }));
    expect(await screen.findByText(/Chỉ nhận ảnh JPG/)).toBeInTheDocument();
    expect(onDone).not.toHaveBeenCalled();
  });

  it("chặn file sai ngay ở trình duyệt", async () => {
    render(<ManualProductForm onSaved={() => undefined} />);
    await userEvent.upload(screen.getByLabelText("Chọn ảnh sản phẩm"), [file("b.gif", "image/gif")], { applyAccept: false });
    expect(await screen.findByText(/b\.gif: chỉ nhận JPG/)).toBeInTheDocument();
  });

  it("xoá ảnh đã tải", async () => {
    const img = { name: "img-aaaaaaaaaaaa.png", url: "/api/products/5/images/img-aaaaaaaaaaaa.png" };
    const f = mockFetch({ body: product(5) });
    const onSaved = vi.fn();
    render(<ManualProductForm product={product(5, { images: [img] })} onSaved={onSaved} />);
    await userEvent.click(screen.getByRole("button", { name: "Xoá ảnh 1" }));
    await vi.waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(f.mock.calls[0][0]).toBe(`/api/products/5/images/${img.name}`);
    expect(f.mock.calls[0][1]!.method).toBe("DELETE");
  });
});
