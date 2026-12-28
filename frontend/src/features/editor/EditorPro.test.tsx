import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, vi } from "vitest";

import { ToastProvider } from "@/components/ui/Toast";
import { routeFetch, scene } from "@/test/fixtures";

import { AiCommandBar, costText, HistoryControls, WordEditor } from "./EditorPro";

afterEach(() => vi.unstubAllGlobals());

const wrap = (ui: React.ReactNode) => render(<ToastProvider>{ui}</ToastProvider>);

describe("Trình chỉnh sửa nâng cao", () => {
  it("ước tính chi phí dễ đọc", () => {
    expect(costText({ provider: "rules", input_tokens: 0, output_tokens: 0, vnd: 0 })).toBe("Không cần AI · 0đ");
    expect(costText({ provider: "gemini", input_tokens: 900, output_tokens: 100, vnd: 0.4 })).toBe("Gemini · ~1.000 token · <1đ");
  });

  it("lệnh AI: xem trước rồi mới áp dụng", async () => {
    const result = {
      summary: "Rút gọn",
      edits: [{ scene_id: 2, delete: true, changes: {} }],
      preview: [{ index: 2, field: "delete", before: "Lời 2", after: null }],
      estimate: { provider: "rules", input_tokens: 0, output_tokens: 0, vnd: 0 },
      source: "rules",
    };
    const f = routeFetch({ "POST /api/videos/7/ai-command": result });
    vi.stubGlobal("fetch", f);
    const labels: string[] = [];
    const applied = vi.fn(async (fn: () => Promise<unknown>, label: string) => {
      labels.push(label);
      await fn().catch(() => undefined);
      return true;
    });
    wrap(<AiCommandBar videoId={7} disabled={false} onApplied={applied} />);
    await userEvent.click(screen.getByRole("button", { name: "Rút gọn còn 30 giây" }));
    await userEvent.click(screen.getByRole("button", { name: /Xem trước/ }));
    expect(await screen.findByText("Lời 2")).toBeInTheDocument();
    expect(applied).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Áp dụng" }));
    await waitFor(() => expect(applied).toHaveBeenCalledTimes(1));
    expect(labels[0]).toMatch(/^Lệnh AI: Rút gọn/);
  });

  it("hoàn tác / làm lại theo vị trí lịch sử", async () => {
    const undo = vi.fn();
    const redo = vi.fn();
    const { rerender } = wrap(<HistoryControls canUndo canRedo={false} onUndo={undo} onRedo={redo} versions={[]} currentId={null} onRestore={() => undefined} disabled={false} />);
    expect(screen.getByRole("button", { name: "Làm lại" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Hoàn tác" }));
    expect(undo).toHaveBeenCalled();
    rerender(
      <ToastProvider>
        <HistoryControls
          canUndo={false}
          canRedo
          onUndo={undo}
          onRedo={redo}
          versions={[{ id: 3, label: "Sửa cảnh 1", created_at: "2026-12-28T05:00:00Z" }, { id: 2, label: "Mở trình chỉnh sửa", created_at: "2026-12-28T04:59:00Z" }]}
          currentId={2}
          onRestore={() => undefined}
          disabled={false}
        />
      </ToastProvider>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Lịch sử phiên bản" }));
    expect(screen.getByText("Đang dùng")).toBeInTheDocument();
    expect(screen.getByText("Sửa cảnh 1")).toBeInTheDocument();
  });

  it("sửa phụ đề từng chữ và cắt đoạn", async () => {
    const words = [
      { text: "Một", start: 0, end: 0.5 },
      { text: "hai", start: 0.5, end: 1 },
      { text: "ba", start: 1, end: 1.5 },
    ];
    const s = { ...scene(1), words, timing_source: "whisper" as const };
    const f = routeFetch({});
    vi.stubGlobal("fetch", f);
    const runs: string[] = [];
    const onRun = vi.fn(async (_fn: () => Promise<unknown>, label: string) => {
      runs.push(label);
      return true;
    });
    wrap(<WordEditor scene={s} disabled={false} onRun={onRun} />);
    await userEvent.click(screen.getByText(/Phụ đề từng chữ/));
    expect(screen.getByRole("button", { name: "Lưu phụ đề" })).toBeDisabled();
    await userEvent.clear(screen.getByLabelText("Chữ 2"));
    await userEvent.type(screen.getByLabelText("Chữ 2"), "Hai");
    await userEvent.click(screen.getByRole("button", { name: "Lưu phụ đề" }));
    await userEvent.click(screen.getByRole("button", { name: "Chọn chữ 2" }));
    await userEvent.click(screen.getByRole("button", { name: /Cắt đoạn 0.5–1.0s/ }));
    expect(runs).toEqual(["Sửa phụ đề", "Cắt 0.5–1.0s"]);
  });
});

import { snapTime } from "./Timeline";
describe("dòng thời gian", () => {
  it("bám vào đầu cảnh gần nhất", () => {
    expect(snapTime(3.9, [0, 4, 8], 0.3)).toBe(4);
    expect(snapTime(5.5, [0, 4, 8], 0.3)).toBe(5.5);
  });
});
