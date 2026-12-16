import "@testing-library/jest-dom/vitest";

// Recharts ResponsiveContainer cần ResizeObserver (jsdom không có).
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver ??= ResizeObserverStub as unknown as typeof ResizeObserver;
