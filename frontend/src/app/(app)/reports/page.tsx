import { PageHeader } from "@/components/ui/Card";
import { ReportsView } from "@/features/reports/ReportsView";

export default function ReportsPage() {
  return (
    <>
      <PageHeader title="Báo cáo" description="Hoa hồng Shopee Affiliate: tạm tính và đã đối soát, theo Sub ID của từng Reel" />
      <ReportsView />
    </>
  );
}
