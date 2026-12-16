import type { ReactNode } from "react";

import { Sidebar } from "@/components/layout/Sidebar";
import { Topbar } from "@/components/layout/Topbar";
import { AuthProvider } from "@/features/auth/AuthProvider";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <AuthProvider>
      <Sidebar />
      <div className="ml-[100px] min-h-screen">
        <Topbar />
        <main className="px-8 pb-10">{children}</main>
      </div>
    </AuthProvider>
  );
}
