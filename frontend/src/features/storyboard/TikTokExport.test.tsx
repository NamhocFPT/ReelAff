import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";

import { routeFetch } from "@/test/fixtures";

import { TikTokExport } from "./TikTokExport";

afterEach(() => vi.unstubAllGlobals());

it("mở gói TikTok: tải video, caption, nhắc bật nhãn AI", async () => {
  routeFetch({
    "GET /api/videos/7/tiktok": {
      video_id: 7,
      title: "Mẹo",
      download_url: "/api/videos/7/download",
      file_name: "meo-tiktok.mp4",
      caption: "Mẹo hay nè\n\n#meo #VetBietHet",
      hashtags: ["#meo", "#VetBietHet"],
      affiliate: false,
      ai_images: false,
      ai_label: true,
      checklist: ["Tải video", "Bật “Nội dung do AI tạo”"],
      note: "ReelAff không tự đăng lên TikTok.",
    },
  });
  render(<TikTokExport videoId={7} />);
  await userEvent.click(screen.getByRole("button", { name: /Xuất cho TikTok/ }));
  expect(await screen.findByRole("link", { name: /Tải video 9:16/ })).toHaveAttribute("href", "/api/videos/7/download");
  expect(screen.getByLabelText("Caption TikTok")).toHaveValue("Mẹo hay nè\n\n#meo #VetBietHet");
  expect(screen.getByText(/Nội dung do AI tạo/)).toBeInTheDocument();
  expect(screen.getByText(/không tự đăng/)).toBeInTheDocument();
});
