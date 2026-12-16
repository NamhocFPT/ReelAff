import { DashboardView } from "@/features/dashboard/DashboardView";
import { api } from "@/lib/api";

export default async function DashboardPage() {
  const data = await api.dashboard();
  return <DashboardView data={data} />;
}
