import { redirect } from "next/navigation";

import { flowQuery } from "@/features/create/flow";

/** Trang cũ "Video tự do" → quy trình Tạo video, nguồn chủ đề tự do. */
export default function FreeVideoPage() {
  redirect(flowQuery({ source: "topic", mode: "manual", count: "one", step: 2 }));
}
