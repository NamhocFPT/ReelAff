import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, vi } from "vitest";

import type { StepState, WorkflowStep } from "@/lib/types";
import { routeFetch } from "@/test/fixtures";

import { HELP, preVideoSteps, STEP_ORDER, WHO } from "./steps";
import { Stepper, VideoStepper } from "./VideoStepper";

afterEach(() => vi.unstubAllGlobals());

const steps = (states: StepState[]): WorkflowStep[] =>
  STEP_ORDER.map((s, i) => ({ ...s, state: states[i], detail: `chi tiết ${s.key}`, href: `/videos/7#${s.key}` }));

describe("Stepper", () => {
  it("có 8 bước đúng thứ tự, nhãn ai làm, và nút Bước tiếp theo trỏ tới bước dở", () => {
    render(<Stepper steps={steps(["done", "done", "done", "done", "done", "needs_you", "locked", "locked"])} />);
    const nav = screen.getByRole("navigation", { name: "Tiến trình video" });
    const items = within(nav).getAllByRole("listitem");
    expect(items).toHaveLength(8);
    STEP_ORDER.forEach((st, i) => expect(items[i]).toHaveTextContent(st.label));
    expect(STEP_ORDER.map((st) => st.label)).toEqual([
      "Ý tưởng",
      "Kịch bản",
      "Phân cảnh",
      "Tạo giọng & hình",
      "Dựng video",
      "Duyệt",
      "Lên lịch đăng",
      "Đã đăng / Báo cáo",
    ]);
    expect(screen.getByText("5/8 bước", { exact: false })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Bước 6: Duyệt — Cần bạn, Bạn làm/ })).toHaveAttribute("aria-current", "step");
    expect(screen.getByRole("link", { name: /Bước tiếp theo: Duyệt video/ })).toHaveAttribute("href", "/videos/7#review");
    expect(screen.getAllByText("Tự động, bạn kiểm tra")).toHaveLength(3);
  });

  it("bấm bước khoá hiện lý do; Hướng dẫn mở/đóng được", async () => {
    render(<Stepper steps={steps(["done", "done", "needs_you", "locked", "locked", "locked", "locked", "locked"])} />);
    await userEvent.click(screen.getByRole("button", { name: /Bước 5: Dựng video — Chưa mở/ }));
    const detail = screen.getByTestId("step-detail");
    expect(detail).toHaveTextContent("chi tiết render");
    expect(within(detail).queryByRole("link", { name: "Tới bước này" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Hướng dẫn/ }));
    expect(screen.getByTestId("help-render")).toHaveTextContent(HELP.render.time!);
    await userEvent.click(screen.getByRole("button", { name: /Hướng dẫn/ }));
    expect(screen.queryByTestId("help-render")).not.toBeInTheDocument();
  });

  it("đã đăng xong thì không còn nút Bước tiếp theo", () => {
    render(<Stepper steps={steps(Array(8).fill("done"))} />);
    expect(screen.queryByRole("link", { name: /Bước tiếp theo/ })).not.toBeInTheDocument();
  });

  it("tiến trình trước khi có video: bước hiện tại cần bạn, sau đó khoá", () => {
    const s = preVideoSteps("script", "#script");
    expect(s.map((x) => x.state)).toEqual(["done", "needs_you", "locked", "locked", "locked", "locked", "locked", "locked"]);
    expect(s[1].href).toBe("#script");
  });

  it("mọi bước có hướng dẫn và nhãn ai làm", () => {
    for (const s of STEP_ORDER) {
      expect(HELP[s.key].you.length).toBeGreaterThan(0);
      expect(HELP[s.key].auto.length).toBeGreaterThan(0);
      expect(WHO[s.who].label).toBeTruthy();
    }
    expect(HELP.schedule.rules?.join(" ")).toMatch(/bình luận đầu tiên/);
  });
});

describe("VideoStepper", () => {
  it("tải tiến trình của video từ máy chủ", async () => {
    routeFetch({
      "GET /api/videos/7/workflow": { done: 2, total: 8, current: null, steps: steps(["done", "done", "running", "locked", "locked", "locked", "locked", "locked"]) },
    });
    render(<VideoStepper videoId={7} version="a" />);
    expect(await screen.findByRole("button", { name: /Bước 3: Phân cảnh — Đang chạy/ })).toBeInTheDocument();
  });
});
