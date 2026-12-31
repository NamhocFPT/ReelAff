import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, vi } from "vitest";

import { ToastProvider } from "@/components/ui/Toast";
import type { CharacterLibrary } from "@/lib/types";
import { routeFetch } from "@/test/fixtures";

import { BLANK, CharacterStudio, characterErrors } from "./CharacterStudio";

const nav = vi.hoisted(() => ({ query: "", replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: nav.replace, push: vi.fn() }), useSearchParams: () => new URLSearchParams(nav.query) }));

afterEach(() => {
  vi.unstubAllGlobals();
  nav.query = "";
  nav.replace.mockClear();
});

const vet = { id: 1, name: "Vẹt", species: "parrot" as const, species_label: "Vẹt", color: "#FAD85D", accent: "#2BB673", accessory: "none" as const, expression: "happy" as const, personality: "", catchphrase: "", voice: "", outfit: "none" as const, outfit_color: "#3A86FF", is_host: true, archived: false };
const LIB: CharacterLibrary = {
  characters: [vet, { ...vet, id: 2, name: "Mây", species: "cloud", species_label: "Mây", is_host: false }],
  species: [
    { id: "parrot", label: "Vẹt" },
    { id: "cat", label: "Mèo" },
    { id: "cloud", label: "Mây" },
  ],
  accessories: [
    { id: "none", label: "Không" },
    { id: "glasses", label: "Kính" },
  ],
  expressions: [{ id: "happy", label: "Vui" }],
  outfits: [
    { id: "none", label: "Không" },
    { id: "apron", label: "Tạp dề" },
  ],
  voices: ["Ngọc Huyền"],
  settings: [{ id: "studio", label: "Studio" }],
};

it("kiểm tra tên, màu và link", () => {
  expect(characterErrors(BLANK).name).toBeTruthy();
  const e = characterErrors({ ...BLANK, name: "Mi", color: "đỏ", personality: "xem www.a.vn" });
  expect(e.color).toMatch(/#RRGGBB/);
  expect(e.personality).toMatch(/link/);
  expect(characterErrors({ ...BLANK, name: "Mi" })).toEqual({});
});

it("danh sách nhân vật, xem trước trực tiếp và tạo nhân vật mới", async () => {
  const fetch = routeFetch({
    "GET /api/characters": LIB,
    "GET /api/series": [],
    "POST /api/characters": { ...vet, id: 3, name: "Mèo Mun", species: "cat", is_host: false },
  });
  render(
    <ToastProvider>
      <CharacterStudio />
    </ToastProvider>,
  );
  expect(await screen.findByText("Sửa: Vẹt")).toBeInTheDocument(); // mặc định mở người dẫn
  const list = screen.getByRole("region", { name: "Danh sách nhân vật" });
  expect(list).toHaveTextContent("Mây");
  expect(list).toHaveTextContent("người dẫn");
  await userEvent.click(screen.getByRole("button", { name: /Thêm nhân vật/ }));
  await userEvent.type(screen.getByLabelText("Tên nhân vật"), "Mèo Mun");
  await userEvent.click(screen.getByRole("button", { name: "Mèo" }));
  await userEvent.selectOptions(screen.getByLabelText("Phụ kiện"), "glasses");
  const preview = screen.getByLabelText("Xem trước nhân vật");
  expect(preview.querySelector('[data-species="cat"]')).not.toBeNull();
  await userEvent.click(screen.getByRole("button", { name: "Tạo nhân vật" }));
  const post = fetch.mock.calls.find(([, i]) => i?.method === "POST");
  expect(JSON.parse(String(post?.[1]?.body))).toMatchObject({ name: "Mèo Mun", species: "cat", accessory: "glasses" });
});

it("tạo nhanh bằng mô tả: điền sẵn form, có trang phục, rồi mới lưu", async () => {
  const draft = { name: "Bông", species: "cat" as const, color: "#FF8FA3", accent: "#2A9D8F", accessory: "glasses" as const, expression: "cheeky" as const, personality: "thỏ hồng", catchphrase: "", voice: "", outfit: "apron" as const, outfit_color: "#FFFFFF" };
  const fetch = routeFetch({
    "GET /api/characters": LIB,
    "GET /api/series": [],
    "POST /api/characters/generate": { draft, source: "rules" },
    "POST /api/characters": { ...vet, ...draft, id: 3, is_host: false },
  });
  render(
    <ToastProvider>
      <CharacterStudio />
    </ToastProvider>,
  );
  await userEvent.click(await screen.findByRole("button", { name: /Thêm nhân vật/ }));
  await userEvent.type(screen.getByLabelText("Mô tả nhân vật"), "mèo hồng tên Bông mặc tạp dề");
  await userEvent.click(screen.getByRole("button", { name: /Gợi ý nhân vật/ }));
  await waitFor(() => expect(screen.getByLabelText("Tên nhân vật")).toHaveValue("Bông"));
  expect(screen.getByLabelText("Trang phục")).toHaveValue("apron");
  expect(screen.getByLabelText("Xem trước nhân vật").querySelector('[data-part="outfit-apron"]')).not.toBeNull();
  expect(fetch.mock.calls.filter(([u, i]) => String(u) === "/api/characters" && i?.method === "POST")).toHaveLength(0);
  await userEvent.click(screen.getByRole("button", { name: "Tạo nhân vật" }));
  const post = fetch.mock.calls.find(([u, i]) => String(u) === "/api/characters" && i?.method === "POST");
  expect(JSON.parse(String(post?.[1]?.body))).toMatchObject({ name: "Bông", outfit: "apron", outfit_color: "#FFFFFF" });
});

it("người que: chọn kiểu tóc, xem trước bằng nét vẽ, lưu kèm kiểu tóc", async () => {
  const lib: CharacterLibrary = {
    ...LIB,
    species: [...LIB.species, { id: "stickman", label: "Người que" }],
    hairs: [
      { id: "none", label: "Không tóc" },
      { id: "bun", label: "Búi tóc" },
    ],
  };
  const fetch = routeFetch({
    "GET /api/characters": lib,
    "GET /api/series": [],
    "POST /api/characters": { ...vet, id: 4, name: "Que", species: "stickman", hair: "bun", is_host: false },
  });
  render(
    <ToastProvider>
      <CharacterStudio />
    </ToastProvider>,
  );
  await userEvent.click(await screen.findByRole("button", { name: /Thêm nhân vật/ }));
  expect(screen.queryByLabelText("Kiểu tóc")).toBeNull();
  await userEvent.type(screen.getByLabelText("Tên nhân vật"), "Que");
  await userEvent.click(screen.getByRole("button", { name: "Người que" }));
  await userEvent.selectOptions(screen.getByLabelText("Kiểu tóc"), "bun");
  expect(screen.getByLabelText("Xem trước nhân vật").querySelector('[data-species="stickman"]')).not.toBeNull();
  await userEvent.click(screen.getByRole("button", { name: "Tạo nhân vật" }));
  const post = fetch.mock.calls.find(([u, i]) => String(u) === "/api/characters" && i?.method === "POST");
  expect(JSON.parse(String(post?.[1]?.body))).toMatchObject({ species: "stickman", hair: "bun" });
});

it("chuỗi: đặt giọng từng nhân vật + phong cách, đổi giọng thì hỏi trước, xem danh sách tập", async () => {
  const series = { id: 7, name: "Chuyện làng", description: "", host_id: 1, guest_id: 2, guest_rotation: [], setting: "studio", intro: "", outro: "", pillar: "", stock_mode: "auto" as const, voices: { "1": "Ngọc Huyền" }, look: "whiteboard" as const, aspect: "" as const, next_episode: 3, episodes: 2, archived: false };
  let puts = 0;
  const fetch = routeFetch({
    "GET /api/characters": LIB,
    "GET /api/series/7": {
      ...series,
      cast: [
        { id: 1, name: "Vẹt", species: "parrot", role: "host", voice: "Ngọc Huyền", from: "series" },
        { id: 2, name: "Mây", species: "cloud", role: "guest", voice: "", from: "channel" },
      ],
      episode_list: [{ id: 41, episode: 1, title: "Chuyện làng · Tập 1: Gặt lúa", status: "draft", look: "whiteboard", aspect: "9:16", voice: "Ngọc Huyền", friend_voice: null, host_id: 1, guest_id: 2 }],
    },
    "GET /api/series": [series],
    "PUT /api/series/7": () => {
      puts += 1;
      return puts === 1 ? { __status: 409, body: { detail: { code: "voice_reread", message: "Đổi giọng ảnh hưởng 2 tập đã có, 9 cảnh đã có tiếng." } } } : { ...series, revoiced: { changed: 2, skipped: 0, scenes: 9 } };
    },
  });
  render(
    <ToastProvider>
      <CharacterStudio />
    </ToastProvider>,
  );
  await userEvent.click(await screen.findByRole("button", { name: "Quản lý" }));
  const detail = await screen.findByLabelText("Quản lý chuỗi Chuyện làng");
  expect(within(detail).getByLabelText("Giọng của Vẹt trong chuỗi")).toHaveValue("Ngọc Huyền");
  expect(detail).toHaveTextContent("Bạn diễn");
  expect(await screen.findByRole("link", { name: /Tập 1: Gặt lúa/ })).toHaveAttribute("href", "/videos/41");
  await userEvent.click(screen.getByRole("button", { name: "Đóng" }));

  await userEvent.click(screen.getByRole("button", { name: "Sửa" }));
  expect(screen.getByLabelText("Phong cách hình của chuỗi")).toHaveValue("whiteboard");
  expect(screen.getByLabelText("Giọng của Vẹt trong chuỗi")).toHaveValue("Ngọc Huyền");
  await userEvent.selectOptions(screen.getByLabelText("Giọng của Vẹt trong chuỗi"), "");
  await userEvent.click(screen.getByRole("button", { name: "Lưu chuỗi" }));
  // tập cũ đã có tiếng: hỏi trước, chưa đổi gì
  expect(await screen.findByRole("alertdialog")).toHaveTextContent("9 cảnh đã có tiếng");
  const bodies = () => fetch.mock.calls.filter(([u, i]) => String(u) === "/api/series/7" && i?.method === "PUT").map(([, i]) => JSON.parse(String(i?.body)));
  expect(bodies()[0]).toMatchObject({ reapply: "ask", look: "whiteboard", voices: {} });
  await userEvent.click(screen.getByRole("button", { name: "Chỉ tập mới" }));
  await waitFor(() => expect(bodies()).toHaveLength(2));
  expect(bodies()[1]).toMatchObject({ reapply: "new" });
});

it("Chuỗi = chuyện nhiều tập: Chuỗi mới mở thẳng form chuyện, chuỗi cũ theo chủ đề vẫn mở và giữ giọng", async () => {
  const topic = { id: 7, name: "Mẹo bếp", description: "", host_id: 1, guest_id: null, guest_rotation: [], setting: "studio", intro: "", outro: "", pillar: "", stock_mode: "auto" as const, voices: { "1": "Ngọc Huyền" }, look: "" as const, aspect: "" as const, next_episode: 1, episodes: 0, archived: false, kind: "chain" as const, mode: "topic" as const, cast_ids: [1] };
  const story = { ...topic, id: 9, name: "Chiếc chìa khoá", kind: "story" as const, mode: "story" as const, cast_ids: [1, 2], episodes: 1, next_episode: 2 };
  routeFetch({
    "GET /api/characters": LIB,
    "GET /api/series/7": { ...topic, cast: [], episode_list: [] },
    "GET /api/series": [topic, story],
    "GET /api/voices": ["Ngọc Huyền"],
    "GET /api/stories/9": { __status: 404, body: { detail: "x" } },
  });
  nav.query = "series=new"; // link cũ "Truyện nhiều tập"
  render(
    <ToastProvider>
      <CharacterStudio />
    </ToastProvider>,
  );
  // không còn bước chọn kiểu: form chuyện nhiều tập mở ngay, không có "Tập lẻ"
  expect(await screen.findByPlaceholderText("Ví dụ: Chiếc chìa khoá đồng")).toBeInTheDocument();
  expect(screen.queryByRole("group", { name: "Kiểu chuỗi" })).not.toBeInTheDocument();
  expect(screen.queryByRole("radio", { name: "Tập lẻ" })).not.toBeInTheDocument();
  expect((await screen.findByText("Chiếc chìa khoá")).parentElement).toHaveTextContent("Chuyện nhiều tập");
  expect(screen.getByText("Mẹo bếp").parentElement).toHaveTextContent("Chuỗi cũ (theo chủ đề)");
  await userEvent.click(screen.getAllByRole("button", { name: "Huỷ" })[0]);
  // chuỗi cũ: mở Quản lý, giọng riêng vẫn còn
  const rows = screen.getAllByRole("button", { name: "Quản lý" });
  await userEvent.click(rows[0]);
  const box = await screen.findByLabelText("Quản lý chuỗi Mẹo bếp");
  expect(within(box).getByLabelText("Giọng của Vẹt trong chuỗi")).toHaveValue("Ngọc Huyền");
  await userEvent.click(screen.getByRole("button", { name: "Mở chuỗi" }));
  expect(nav.replace).toHaveBeenCalledWith("/characters?story=9", { scroll: false });
});

it("Quản lý chuyện nhiều tập: giọng từng nhân vật (hỏi trước khi đổi tập cũ), thêm từ mẫu, danh sách tập", async () => {
  const row = { id: 9, name: "Chiếc liềm", description: "", host_id: 1, guest_id: 2, guest_rotation: [], setting: "studio", intro: "", outro: "", pillar: "", stock_mode: "auto" as const, voices: {}, look: "" as const, aspect: "" as const, next_episode: 2, episodes: 1, archived: false, kind: "story" as const, mode: "story" as const, cast_ids: [1, 2] };
  const story = {
    id: 9, name: "Chiếc liềm", setting: "studio", mode: "series", premise: "", genre: "", episodes_planned: 3, seconds: 60,
    narrator: { on: true, voice: "Ngọc Huyền" },
    cast: [
      { character_id: 1, key: "c1", name: "Vẹt", role: "", gender: "", voice: "Ngọc Huyền", voice_info: {} },
      { character_id: 2, key: "c2", name: "Mây", role: "", gender: "", voice: "Hải Đăng", voice_info: {} },
    ],
    voice_warnings: [], voices_locked: true, outline: null, outline_by: "", outline_approved: true, memory: [], emotions: {}, narrator_name: "Người dẫn truyện", has_key: false,
    episodes: [
      { no: 1, outline: { title: "Liềm cùn" }, fmt: "episode", state: "approved", lines: [], caption: "", rules: null, rewritten: false, accepted: false, flags: [], by: "", can_write: null, video_id: 41, video_status: "pending_review" },
      { no: 2, outline: { title: "Lò rèn" }, fmt: "episode", state: "empty", lines: [], caption: "", rules: null, rewritten: false, accepted: false, flags: [], by: "", can_write: null, video_id: null, video_status: null },
    ],
  };
  const created = { ...vet, id: 3, name: "Tèo", species: "stickman" as const, species_label: "Người que", is_host: false };
  const puts: Record<string, unknown>[] = [];
  let lib = { ...LIB, voices: ["Ngọc Huyền", "Hải Đăng", "Trúc Ly"] };
  routeFetch({
    "GET /api/characters": () => lib,
    "GET /api/series": [row],
    "GET /api/stories/9": story,
    "POST /api/characters": () => {
      lib = { ...lib, characters: [...lib.characters, created] };
      return created;
    },
    "PUT /api/stories/9": (init?: RequestInit) => {
      const b = JSON.parse(String(init?.body));
      puts.push(b);
      return puts.length === 1 ? { __status: 409, body: { detail: { code: "voice_reread", message: "Đổi giọng ảnh hưởng 1 tập đã dựng, 4 cảnh đã có tiếng." } } } : story;
    },
  });
  render(
    <ToastProvider>
      <CharacterStudio />
    </ToastProvider>,
  );
  await userEvent.click(await screen.findByRole("button", { name: "Quản lý" }));
  const box = await screen.findByLabelText("Quản lý chuỗi Chiếc liềm");
  expect(within(box).getByLabelText("Giọng của Mây trong chuỗi")).toHaveValue("Hải Đăng");
  expect(within(box).getByLabelText("Giọng người dẫn truyện trong chuỗi")).toHaveValue("Ngọc Huyền");
  expect(within(box).getByRole("link", { name: "Tập 1: Liềm cùn" })).toHaveAttribute("href", "/videos/41");
  expect(box).toHaveTextContent("Tập 2: Lò rèn");
  await userEvent.selectOptions(within(box).getByLabelText("Giọng của Mây trong chuỗi"), "Trúc Ly");
  expect(await screen.findByRole("alertdialog")).toHaveTextContent("4 cảnh đã có tiếng");
  expect(puts[0]).toMatchObject({ reapply: "ask", cast: [{ character_id: 1, voice: "Ngọc Huyền" }, { character_id: 2, voice: "Trúc Ly" }] });
  await userEvent.click(screen.getByRole("button", { name: "Chỉ tập mới" }));
  await waitFor(() => expect(puts).toHaveLength(2));
  expect(puts[1]).toMatchObject({ reapply: "new" });
  await userEvent.click(within(box).getByRole("button", { name: /Thêm nhân vật vào chuỗi/ }));
  await userEvent.click(within(screen.getByRole("group", { name: "Mẫu người que cho chuỗi" })).getByRole("button", { name: /Thêm Tèo/ }));
  await waitFor(() => expect(puts).toHaveLength(3));
  expect((puts[2] as { cast: { character_id: number }[] }).cast.map((m) => m.character_id)).toEqual([1, 2, 3]);
});

it("quản lý chuỗi: thêm nhân vật từ mẫu người que vào chuỗi, gán giọng riêng", async () => {
  const series = { id: 7, name: "Mẹo bếp", description: "", host_id: 1, guest_id: null, guest_rotation: [], setting: "studio", intro: "", outro: "", pillar: "", stock_mode: "auto" as const, voices: {}, look: "" as const, aspect: "" as const, next_episode: 2, episodes: 1, archived: false, kind: "chain" as const, mode: "topic" as const, cast_ids: [1] };
  const created = { ...vet, id: 3, name: "Tèo", species: "stickman" as const, species_label: "Người que", is_host: false, hair: "spiky" as const };
  const bodies: Record<string, unknown>[] = [];
  let lib = LIB;
  routeFetch({
    "GET /api/characters": () => lib,
    "GET /api/series/7": { ...series, cast: [], episode_list: [{ id: 41, episode: 1, title: "Mẹo bếp · Tập 1", status: "pending_review", look: "", aspect: "9:16", voice: "Ngọc Huyền", friend_voice: null, host_id: 1, guest_id: null }] },
    "GET /api/series": [series],
    "POST /api/characters": (init?: RequestInit) => {
      bodies.push(JSON.parse(String(init?.body)));
      lib = { ...LIB, characters: [...LIB.characters, created] };
      return created;
    },
    "PUT /api/series/7": (init?: RequestInit) => {
      const b = JSON.parse(String(init?.body));
      bodies.push(b);
      return { ...series, ...b };
    },
  });
  render(
    <ToastProvider>
      <CharacterStudio />
    </ToastProvider>,
  );
  expect(await screen.findByRole("group", { name: "Mẫu người que" })).toBeInTheDocument();
  await userEvent.click(await screen.findByRole("button", { name: "Quản lý" }));
  const box = await screen.findByLabelText("Quản lý chuỗi Mẹo bếp");
  expect(box).toHaveTextContent("Người dẫn");
  expect(screen.getByRole("link", { name: "Mẹo bếp · Tập 1" })).toHaveAttribute("href", "/videos/41");
  expect(screen.getByRole("link", { name: /Tạo tập 2/ })).toHaveAttribute("href", "/create?source=topic&series=7");
  await userEvent.click(screen.getByRole("button", { name: /Thêm nhân vật vào chuỗi/ }));
  const presets = screen.getByRole("group", { name: "Mẫu người que cho chuỗi" });
  await userEvent.click(within(presets).getByRole("button", { name: /Thêm Tèo/ }));
  await waitFor(() => expect(bodies).toHaveLength(2));
  expect(bodies[0]).toMatchObject({ name: "Tèo", species: "stickman", hair: "spiky", voice: "" });
  expect(bodies[1]).toMatchObject({ host_id: 1, guest_id: 3, reapply: "ask" });
});
