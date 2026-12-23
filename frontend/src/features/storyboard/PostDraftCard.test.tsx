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

it("video nội dung tự do: không có bình luận chứa link, không dòng công khai", async () => {
  routeFetch({
    "GET /api/videos/6/post-draft": {
      caption: "Ngủ trưa bao lâu? 👇\n\nTheo dõi Vẹt Biết Hết để xem thêm nha!",
      first_comment: "",
      has_link: false,
      affiliate: false,
      credits: "",
      disclosure: "",
      page_name: "Vẹt Biết Hết",
    },
  });
  render(
    <ToastProvider>
      <PostDraftCard videoId={6} />
    </ToastProvider>,
  );
  expect(await screen.findByTestId("post-caption")).toHaveTextContent("Theo dõi Vẹt Biết Hết");
  expect(screen.getByTestId("post-caption")).not.toHaveTextContent("tiếp thị liên kết");
  expect(screen.queryByTestId("post-comment")).not.toBeInTheDocument();
  expect(screen.getByTestId("post-no-link")).toHaveTextContent("không có link tiếp thị");
});
