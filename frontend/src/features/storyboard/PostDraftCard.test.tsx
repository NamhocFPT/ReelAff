import { render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { ToastProvider } from "@/components/ui/Toast";
import { routeFetch } from "@/test/fixtures";

import { PostDraftCard } from "./PostDraftCard";

afterEach(() => vi.unstubAllGlobals());

it("nháp bài đăng: caption không link, bình luận đầu có chỗ dán link khi chưa có", async () => {
  routeFetch({
    "GET /api/videos/5/post-draft": {
      caption: "Vẹt soi giá 👇\n\nVideo có chứa link tiếp thị liên kết Shopee",
      first_comment: "👉 Link sản phẩm: [DÁN LINK TIẾP THỊ LIÊN KẾT]\nVideo có chứa link tiếp thị liên kết Shopee",
      has_link: false,
      credits: "",
      disclosure: "Video có chứa link tiếp thị liên kết Shopee",
      page_name: "Vẹt Biết Hết",
    },
  });
  render(
    <ToastProvider>
      <PostDraftCard videoId={5} />
    </ToastProvider>,
  );
  expect(await screen.findByTestId("post-caption")).toHaveTextContent("Vẹt soi giá");
  expect(screen.getByTestId("post-caption")).not.toHaveTextContent("http");
  expect(screen.getByTestId("post-comment")).toHaveTextContent("[DÁN LINK TIẾP THỊ LIÊN KẾT]");
  expect(screen.getByText(/Chưa có link tiếp thị/)).toBeInTheDocument();
  expect(screen.getByText(/Theo giọng “Vẹt Biết Hết”/)).toBeInTheDocument();
});
