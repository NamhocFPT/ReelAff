import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";

import { routeFetch } from "@/test/fixtures";

import { MusicLibraryPage, VoiceLibrary } from "./SoundLibrary";

afterEach(() => vi.unstubAllGlobals());

it("Giọng đọc: mở sẵn bộ chọn giọng; đóng rồi mở lại được", async () => {
  vi.stubGlobal("fetch", routeFetch({ "GET /api/voices/catalog": { voices: [], favorites: [], default: "" } }));
  render(<VoiceLibrary />);
  expect(await screen.findByRole("dialog", { name: "Giọng đọc" })).toBeInTheDocument();
  await userEvent.keyboard("{Escape}");
  await userEvent.click(screen.getByRole("button", { name: /Mở danh sách giọng/ }));
  expect(screen.getByRole("dialog", { name: "Giọng đọc" })).toBeInTheDocument();
});

it("Nhạc nền: mở sẵn thư viện nhạc (không có nút gắn vào video)", async () => {
  vi.stubGlobal("fetch", routeFetch({ "GET /api/music": { lists: [], tracks: [], favorites: [], mine: [] } }));
  render(<MusicLibraryPage />);
  expect(await screen.findByRole("dialog")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Bỏ nhạc" })).not.toBeInTheDocument();
});
