import { PageHeader } from "@/components/ui/Card";
import { AssetLibrary } from "@/features/assets/AssetLibrary";

export const metadata = { title: "Tài nguyên · ReelAff" };

export default function AssetsPage() {
  return (
    <>
      <PageHeader title="Kho tài nguyên" description="Video, ảnh sản phẩm, cảnh nền, nhạc, nhân vật và mẫu tham khảo ở một chỗ: gắn nhãn, đánh dấu yêu thích, dùng lại cho video khác." />
      <AssetLibrary />
    </>
  );
}
