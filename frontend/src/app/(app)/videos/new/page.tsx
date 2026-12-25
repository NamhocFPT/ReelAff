import { redirect } from "next/navigation";

import { flowQuery } from "@/features/create/flow";

/** Trang cũ "Tạo video sản phẩm" → quy trình Tạo video, nguồn sản phẩm. */
export default async function NewVideoPage({ searchParams }: { searchParams: Promise<{ product?: string }> }) {
  const { product } = await searchParams;
  redirect(flowQuery({ source: "product", mode: "manual", count: "one", step: 2, product: Number(product) || undefined }));
}
