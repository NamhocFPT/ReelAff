import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, vi } from "vitest";

import { ToastProvider } from "@/components/ui/Toast";
import { RunProgress } from "@/features/auto/AutoView";
import type { RulesVerdict } from "@/lib/types";
import { autoRun, routeFetch } from "@/test/fixtures";

import { ScriptCheckButton } from "./RulesPanel";

afterEach(() => vi.unstubAllGlobals());

const FAIL: RulesVerdict = {
  ok: false,
  label: "Chưa đạt quy chế",
  problems: [
    { part: "hook", part_label: "Mở đầu", reason: "Mở đầu bằng lời chào / tự giới thiệu", index: 0, line: "Xin chào các bạn", gate: true },
    { part: "banned", part_label: "Câu bị cấm", reason: "Xin like / chia sẻ / tag", index: 3, line: "Nhớ like nhé", gate: true },
  ],
  warnings: [{ part: "middle", part_label: "Thân bài", reason: "Câu độn", index: 2, line: "Nói chung là", gate: false }],
  hook_type: "story_open",
  fmt: "standalone",
  with_plan: false,
};

const ui = (el: React.ReactElement) => render(<ToastProvider>{el}</ToastProvider>);

it("Cần sửa: hiện lý do theo cảnh, sửa lời rồi kiểm lại (không AI), hoặc Vẫn dùng", async () => {
  const run = autoRun(4, { status: "needs_fix", stage: "script", video_id: null, error: "Chưa đạt quy chế", rules: FAIL, script: "Xin chào các bạn\nCâu hai\nNói chung là\nNhớ like nhé" });
  const fetch = routeFetch({
    "PUT /api/auto/runs/4/script": { ...run, status: "queued", error: null },
    "POST /api/auto/runs/4/accept-script": { ...run, status: "queued", rules_override: true },
  });
  const onChange = vi.fn();
  ui(<RunProgress run={run} onChange={onChange} />);
  expect(screen.getByText("Cần sửa")).toBeInTheDocument();
  expect(screen.getByText(/Mở đầu · cảnh 1:/)).toBeInTheDocument();
  expect(screen.getByText(/Câu bị cấm · cảnh 4:/)).toBeInTheDocument();
  expect(screen.getByText("“Xin chào các bạn”")).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: /Xem & duyệt/ })).not.toBeInTheDocument();

  const box = screen.getByLabelText("Lời đọc (mỗi dòng một cảnh)");
  await userEvent.clear(box);
  await userEvent.type(box, "Năm 1536 có một nghề lạ.{enter}Vì sao nghề ấy biến mất?");
  await userEvent.click(screen.getByRole("button", { name: /Kiểm tra lại và chạy tiếp/ }));
  const put = fetch.mock.calls.find(([, i]) => i?.method === "PUT");
  expect(JSON.parse(String(put?.[1]?.body))).toEqual({ lines: ["Năm 1536 có một nghề lạ.", "Vì sao nghề ấy biến mất?"] });
  expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ status: "queued" }));

  await userEvent.click(screen.getByRole("button", { name: "Vẫn dùng" }));
  expect(fetch.mock.calls.some(([u, i]) => String(u).endsWith("/accept-script") && i?.method === "POST")).toBe(true);
});

it("Kiểm tra quy chế cho bản nháp: chỉ đọc, hiện kết quả", async () => {
  const fetch = routeFetch({ "GET /api/videos/7/script-check": { ...FAIL, summary: "x" } });
  ui(<ScriptCheckButton videoId={7} />);
  await userEvent.click(screen.getByRole("button", { name: /Kiểm tra quy chế/ }));
  expect(await screen.findByText("Chưa đạt quy chế kịch bản")).toBeInTheDocument();
  expect(screen.getByText(/Lưu ý thêm \(1, không chặn\)/)).toBeInTheDocument();
  expect(fetch.mock.calls.every(([, i]) => !i?.method || i.method === "GET")).toBe(true);
});

it("Kiểm tra quy chế: kịch bản lạc chủ đề hiện Đúng chủ đề kèm lý do", async () => {
  const drift: RulesVerdict = {
    ...FAIL,
    problems: [{ part: "topic", part_label: "Đúng chủ đề", reason: "Lạc chủ đề: kịch bản nói về “cơ, tạ” nhưng nguồn nói về “lúa, gặt” (0/30 từ chung)", index: 1, line: "Thiếu protein", gate: true }],
    warnings: [],
  };
  vi.stubGlobal("fetch", routeFetch({ "GET /api/videos/7/script-check": { ...drift, summary: "x" } }));
  ui(<ScriptCheckButton videoId={7} />);
  await userEvent.click(screen.getByRole("button", { name: /Kiểm tra quy chế/ }));
  expect(await screen.findByText(/Đúng chủ đề/)).toBeInTheDocument();
  expect(screen.getByText(/Lạc chủ đề: kịch bản nói về/)).toBeInTheDocument();
});
