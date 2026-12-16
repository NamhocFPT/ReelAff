import { Suspense } from "react";

import { PageHeader } from "@/components/ui/Card";
import { PageSkeleton } from "@/components/ui/PageState";
import { ProductsView } from "@/features/products/ProductsView";

export default function ProductsPage() {
  return (
    <>
      <PageHeader
        title="Sản phẩm"
        description="Chọn sản phẩm từ Shopee Affiliate, lưu lại và tạo link aff kèm 5 Sub ID để đo hiệu quả từng Reel."
      />
      <Suspense fallback={<PageSkeleton />}>
        <ProductsView />
      </Suspense>
    </>
  );
}
