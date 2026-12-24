// Chỉ dùng trong test (render nhân vật ra chuỗi để so sánh); dự án video không cài @types/react-dom.
declare module "react-dom/server" {
  import type { ReactElement } from "react";
  export function renderToStaticMarkup(element: ReactElement): string;
}
