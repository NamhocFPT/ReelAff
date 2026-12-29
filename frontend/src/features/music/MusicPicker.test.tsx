import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { routeFetch, storyboard } from "@/test/fixtures";

import { nowPlaying } from "../voices/player";
import { MusicPickerDialog } from "./MusicPicker";

const track = (id: number, title: string, list_id: string, extra = {}) => ({
  id,
  title,
  artist: "ReelAff (tạo bằng mã)",
  list_id,
  source: "generated",
  source_url: "",
  license_name: "Tự tạo",
  license_url: "",
  credit_text: "",
  needs_credit: false,
  duration: 24.6,
  bpm: 78,
  mine: false,
  favorite: false,
  banned: false,
  usable: true,
  problem: "",
  url: `/api/music/file/${id}`,
  ...extra,
});

const library = (tracks = [track(1, "Trang sách cũ", "ke_chuyen"), track(2, "Lối mòn", "ke_chuyen"), track(3, "Khởi động", "nang_dong")]) => ({
  lists: [
    { id: "ke_chuyen", label: "Kể chuyện / lịch sử", count: 2 },
    { id: "hoi_hop", label: "Hồi hộp", count: 0 },
    { id: "vui_nhon", label: "Vui nhộn", count: 0 },
    { id: "nhe_nhang", label: "Nhẹ nhàng", count: 0 },
    { id: "nang_dong", label: "Năng động (review, mẹo nhanh)", count: 1 },
    { id: "trang_trong", label: "Trang trọng", count: 0 },
  ],
  tracks,
  my_lists: [],
  auto_music: true,
});

const plays: string[] = [];
class FakeAudio {
  src: string;
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(src: string) {
    this.src = src;
  }
  play() {
    plays.push(this.src);
    return Promise.resolve();
  }
  pause() {}
}

beforeEach(() => {
  plays.length = 0;
  vi.stubGlobal("Audio", FakeAudio);
});
afterEach(() => vi.unstubAllGlobals());

describe("thư viện nhạc", () => {
  it("danh sách theo tâm trạng, nghe thử một bài một lúc, Esc đóng và dừng tiếng", async () => {
    vi.stubGlobal("fetch", routeFetch({ "GET /api/music": library() }));
    const onClose = vi.fn();
    render(<MusicPickerDialog open onClose={onClose} />);
    const list = await screen.findByRole("list", { name: "Các bài nhạc" });
    expect(within(list).getByText("Trang sách cũ")).toBeInTheDocument();
    expect(within(list).queryByText("Khởi động")).not.toBeInTheDocument();
    expect(within(list).getAllByText("Tự tạo bằng mã · không cần ghi công")).toHaveLength(2);
    await userEvent.click(screen.getByRole("button", { name: "Nghe thử bài Trang sách cũ" }));
    expect(plays).toEqual(["/api/music/file/1"]);
    await userEvent.click(screen.getByRole("button", { name: "Nghe thử bài Lối mòn" }));
    expect(nowPlaying()).toBe("music-2");
    expect(screen.getByRole("button", { name: "Nghe thử bài Trang sách cũ" })).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(screen.getByRole("tab", { name: /Năng động/ }));
    expect(await screen.findByText("Khởi động")).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalled();
    expect(nowPlaying()).toBeNull();
  });

  it("dùng bài cho video, không dùng bài nữa, yêu thích", async () => {
    const calls: string[] = [];
    vi.stubGlobal(
      "fetch",
      routeFetch({
        "GET /api/music": library(),
        "PUT /api/music/1/pref": (i?: RequestInit) => {
          calls.push(`pref ${String(i?.body)}`);
          return track(1, "Trang sách cũ", "ke_chuyen", JSON.parse(String(i?.body)));
        },
        "POST /api/videos/7/music-track": (i?: RequestInit) => {
          calls.push(`use ${String(i?.body)}`);
          return storyboard([]);
        },
      }),
    );
    const onUsed = vi.fn();
    render(<MusicPickerDialog open onClose={() => undefined} videoId={7} currentId={2} onUsed={onUsed} />);
    await screen.findByText("Trang sách cũ");
    expect(screen.getByText("đang dùng")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Yêu thích bài Trang sách cũ" }));
    await userEvent.click(screen.getAllByRole("button", { name: "Không dùng bài này nữa" })[0]);
    await userEvent.click(screen.getAllByRole("button", { name: "Dùng bài này" })[0]);
    await waitFor(() => expect(calls.length).toBe(3));
    await waitFor(() => expect(onUsed).toHaveBeenCalled());
    expect(calls).toEqual(['pref {"favorite":true}', 'pref {"banned":true}', 'use {"track_id":1}']);
  });

  it("tải bài lên cần tick có quyền dùng, có lưu ý về Content ID của Pixabay", async () => {
    vi.stubGlobal("fetch", routeFetch({ "GET /api/music": library() }));
    render(<MusicPickerDialog open onClose={() => undefined} />);
    await screen.findByText("Trang sách cũ");
    await userEvent.click(screen.getByText("Tải bài của bạn lên"));
    expect(screen.getByText(/Content ID/)).toBeInTheDocument();
    const btn = screen.getByRole("button", { name: /Tải lên/ });
    expect(btn).toBeDisabled();
  });
});
