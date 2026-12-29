import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { routeFetch, scene, storyboard } from "@/test/fixtures";

import { nowPlaying } from "./player";
import { VoiceField, VoicePickerDialog } from "./VoicePicker";

const row = (name: string, extra = {}) => ({ name, gender: "Nữ", region: "Bắc", style: "Phong cách tự nhiên", favorite: false, sample: { key: name, status: "ready", url: `/api/voices/file/${name}.wav` }, ...extra });
const catalog = (voices = [row("Trúc Ly"), row("Mai Anh", { sample: { key: "m", status: "pending" } })]) => ({ voices, default: "Trúc Ly", sample_text: "Xin chào", max_text: 200, speed_supported: false });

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

describe("bộ chọn giọng", () => {
  it("phát / dừng một giọng, chỉ một đoạn phát một lúc, hiện thông tin thật của giọng", async () => {
    vi.stubGlobal("fetch", routeFetch({ "GET /api/voices/catalog": catalog(), "POST /api/voices/preview": (i?: RequestInit) => {
      const v = JSON.parse(String(i?.body)).voice;
      return { key: v, status: "ready", url: `/api/voices/file/${v}.wav` };
    } }));
    render(<VoicePickerDialog open value="Trúc Ly" onPick={() => undefined} onClose={() => undefined} />);
    const list = await screen.findByRole("list", { name: "Danh sách giọng" });
    expect(within(list).getAllByText("Nữ · giọng Bắc · Phong cách tự nhiên")).toHaveLength(2);
    expect(await within(list).findByText("đang tạo đoạn mẫu")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Nghe thử giọng Trúc Ly" }));
    await waitFor(() => expect(plays).toEqual(["/api/voices/file/Trúc Ly.wav"]));
    expect(screen.getByRole("button", { name: "Dừng giọng Trúc Ly" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(screen.getByRole("button", { name: "Nghe thử giọng Mai Anh" }));
    await waitFor(() => expect(nowPlaying()).toBe("Mai Anh|"));
    expect(screen.getByRole("button", { name: "Nghe thử giọng Trúc Ly" })).toHaveAttribute("aria-pressed", "false");
    await userEvent.keyboard("{Escape}");
    expect(nowPlaying()).toBeNull();
  });

  it("nghe với câu đầu của video, gắn sao, đặt mặc định, chọn giọng", async () => {
    const f = routeFetch({
      "GET /api/voices/catalog": catalog(),
      "GET /api/videos/7/storyboard": storyboard([scene(1, { narration: "Câu đầu của video" })]),
      "POST /api/voices/preview": { key: "x", status: "ready", url: "/api/voices/file/x.wav" },
      "PUT /api/voices/favorite": { favorites: ["Mai Anh"] },
      "PUT /api/voices/default": { default: "Mai Anh" },
    });
    vi.stubGlobal("fetch", f);
    const onPick = vi.fn();
    render(<VoicePickerDialog open value="Trúc Ly" onPick={onPick} onClose={() => undefined} videoId={7} />);
    expect(await screen.findByDisplayValue("Câu đầu của video")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /đọc câu này/ }));
    await waitFor(() => expect(plays).toEqual(["/api/voices/file/x.wav"]));
    const body = JSON.parse(String(f.mock.calls.find(([u]) => String(u) === "/api/voices/preview")?.[1]?.body));
    expect(body).toMatchObject({ voice: "Trúc Ly", text: "Câu đầu của video" });
    await userEvent.click(screen.getByRole("button", { name: "Gắn sao giọng Mai Anh" }));
    await userEvent.click(screen.getByRole("button", { name: /^Mai Anh/ }));
    await userEvent.click(screen.getByRole("button", { name: "Đặt làm giọng mặc định" }));
    expect(await screen.findByText(/Đã đặt “Mai Anh” làm giọng mặc định/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Dùng giọng này" }));
    expect(onPick).toHaveBeenCalledWith("Mai Anh");
  });

  it("ô chọn giọng trong form vẫn gửi theo tên ô", async () => {
    vi.stubGlobal("fetch", routeFetch({ "GET /api/voices/catalog": catalog() }));
    render(
      <form aria-label="f">
        <VoiceField name="voice" ariaLabel="Giọng đọc" emptyLabel="Mặc định" voices={["Trúc Ly", "Mai Anh"]} />
      </form>,
    );
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Giọng đọc" }), "Mai Anh");
    const fd = new FormData(screen.getByRole("form", { name: "f" }) as HTMLFormElement);
    expect(fd.get("voice")).toBe("Mai Anh");
    expect(screen.getByRole("button", { name: /Nghe thử/ })).toBeInTheDocument();
  });
});
