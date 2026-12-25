import "@testing-library/jest-dom/vitest";

// Recharts ResponsiveContainer cần ResizeObserver (jsdom không có).
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver ??= ResizeObserverStub as unknown as typeof ResizeObserver;

// Kho tác vụ nền nằm ngoài React: xoá sau mỗi test để không lẫn kết quả giữa các test.
import { afterEach } from "vitest";

import { resetTasks } from "@/lib/tasks";

afterEach(() => resetTasks());
