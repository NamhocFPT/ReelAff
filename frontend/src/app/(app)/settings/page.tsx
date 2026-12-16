import { Suspense } from "react";

import { PageHeader } from "@/components/ui/Card";
import { PageSkeleton } from "@/components/ui/PageState";
import { SettingsView } from "@/features/settings/SettingsView";

export default function SettingsPage() {
  return (
    <>
      <PageHeader
        title="Cài đặt"
        description="Hồ sơ, mật khẩu và khoá API của tài khoản. Khoá được mã hoá trên máy, không hiển thị lại."
      />
      <Suspense fallback={<PageSkeleton />}>
        <SettingsView />
      </Suspense>
    </>
  );
}
