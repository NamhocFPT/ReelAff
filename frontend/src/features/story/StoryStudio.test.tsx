import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, vi } from "vitest";

import { ToastProvider } from "@/components/ui/Toast";
import type { Story, StoryEpisode } from "@/lib/types";
import { routeFetch } from "@/test/fixtures";

import { StoryStudio } from "./StoryStudio";

afterEach(() => vi.unstubAllGlobals());

const ui = (el: React.ReactElement) => render(<ToastProvider>{el}</ToastProvider>);

const ep = (no: number, over: Partial<StoryEpisode> = {}): StoryEpisode => ({
  no,
  outline: { no, title: `Tên tập ${no}`, summary: "Diễn biến", question: "Câu hỏi?", cliff: no < 3 ? "Dẫn sang" : "" },
  fmt: no < 3 ? "episode" : "final",
  state: "empty",
  lines: [],
  caption: "",
  rules: null,
  rewritten: false,
  accepted: false,
  flags: [],
  by: "",
  can_write: no === 1 ? null : `Duyệt lời tập ${no - 1} trước khi viết tập ${no}.`,
  video_id: null,
  video_status: null,
  ...over,
});

const STORY: Story = {
  id: 5,
  name: "Chiếc chìa khoá đồng",
  setting: "studio",
  mode: "series",
  premise: "Ba bạn nhỏ",
  genre: "",
  episodes_planned: 3,
  seconds: 75,
  narrator: { on: true, voice: "Thiện Minh" },
  cast: [
    { character_id: 1, key: "c1", name: "Bin", role: "cậu bé", gender: "Nam", voice: "Hải Đăng", voice_info: { gender: "Nam" } },
    { character_id: 2, key: "c2", name: "Na", role: "", gender: "Nữ", voice: "Trúc Ly", voice_info: { gender: "Nữ" } },
  ],
  voice_warnings: [],
  voices_locked: false,
  outline: { title: "Chiếc chìa khoá đồng", logline: "Tóm tắt", episodes: [1, 2, 3].map((n) => ep(n).outline!) },
  outline_by: "ai",
  outline_approved: true,
  memory: [],
  episodes: [ep(1), ep(2), ep(3)],
  emotions: { neutral: "bình thường", happy: "vui", sad: "buồn", surprised: "ngạc nhiên", excited: "hào hứng", sleepy: "mệt mỏi" },
  narrator_name: "Người dẫn truyện",
  has_key: true,
};

it("Truyện: báo chi phí tối đa trước khi viết, tập sau bị khoá tới khi duyệt tập trước", async () => {
  const written: Story = {
    ...STORY,
    episodes: [
      ep(1, {
        state: "written",
        lines: [
          { speaker: "c1", name: "Bin", text: "Dưới gốc bàng có chìa khoá.", emotion: "surprised", action: "" },
          { speaker: "narrator", name: "Người dẫn truyện", text: "Ai đã đánh rơi nó?", emotion: "neutral", action: "" },
        ],
        rules: { ok: true, label: "Đạt quy chế", problems: [], warnings: [], hook_type: "mystery", fmt: "episode", with_plan: true },
      }),
      ep(2),
      ep(3),
    ],
  };
  const fetch = routeFetch({
    "GET /api/stories": [],
    "GET /api/stories/5": STORY,
    "GET /api/stories/5/estimate?step=outline": { has_key: true, calls_max: 1, vnd_max: 120, step: "outline" },
    "GET /api/stories/5/estimate?step=episode": { has_key: true, calls_max: 2, vnd_max: 300, step: "episode" },
    "POST /api/stories/5/episodes/1/write": written,
    "POST /api/stories/5/episodes/1/approve": { ...written, episodes: [ep(1, { ...written.episodes[0], state: "approved" }), ep(2, { can_write: null }), ep(3)] },
  });
  ui(<StoryStudio storyId={5} onOpen={vi.fn()} />);
  expect(await screen.findByText("Tập 1: Tên tập 1")).toBeInTheDocument();
  expect((await screen.findAllByText(/Tối đa 2 lần gọi AI · ước tính tối đa 300 đ/)).length).toBeGreaterThan(0);
  expect(screen.getByText("Duyệt lời tập 1 trước khi viết tập 2.")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: /Viết tập này bằng AI/ }));
  const lines = await screen.findByRole("list", { name: "Lời thoại tập 1" });
  expect(within(lines).getByDisplayValue("Dưới gốc bàng có chìa khoá.")).toBeInTheDocument();
  expect(within(lines).getAllByRole("combobox", { name: /Người nói/ })[1]).toHaveValue("narrator");
  await userEvent.click(screen.getByRole("button", { name: /Duyệt lời tập 1/ }));
  expect(await screen.findByRole("button", { name: /Tạo video tập 1/ })).toBeInTheDocument();
  expect(fetch.mock.calls.some(([u, i]) => String(u).endsWith("/episodes/1/approve") && i?.method === "POST")).toBe(true);
});

it("Truyện mới: cần 2–4 nhân vật trước khi tạo", async () => {
  routeFetch({
    "GET /api/stories": [],
    "GET /api/characters": { characters: [{ id: 1, name: "Bin", archived: false }, { id: 2, name: "Na", archived: false }, { id: 3, name: "Mít", archived: false }], species: [], accessories: [], expressions: [], outfits: [] },
    "GET /api/voices": ["Hải Đăng", "Trúc Ly"],
  });
  ui(<StoryStudio onOpen={vi.fn()} />);
  await userEvent.type(screen.getByPlaceholderText("Ví dụ: Chiếc chìa khoá đồng"), "Truyện thử");
  const create = screen.getByRole("button", { name: /Tạo truyện/ });
  await userEvent.click(await screen.findByRole("button", { name: "Bin" }));
  expect(create).toBeDisabled();
  await userEvent.click(screen.getByRole("button", { name: "Na" }));
  expect(create).toBeEnabled();
  expect(screen.getByLabelText("Giọng của Na")).toBeInTheDocument();
});
