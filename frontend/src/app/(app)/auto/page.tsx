import { redirect } from "next/navigation";

import { flowQuery } from "@/features/create/flow";

/** Trang cũ "Tự động tạo video" → quy trình Tạo video (chế độ tự động / hàng loạt). */
export default async function AutoPage({ searchParams }: { searchParams: Promise<{ product?: string; run?: string; tab?: string }> }) {
  const { product, run, tab } = await searchParams;
  redirect(flowQuery({ source: "product", mode: "auto", count: tab === "batch" ? "batch" : "one", step: 2, product: Number(product) || undefined, run: Number(run) || undefined }));
}
