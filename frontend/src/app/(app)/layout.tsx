import type { ReactNode } from "react";

import { Sidebar } from "@/components/layout/Sidebar";
import { Topbar } from "@/components/layout/Topbar";
import { ToastProvider } from "@/components/ui/Toast";
import { AuthProvider } from "@/features/auth/AuthProvider";
import { ConnectionsProvider } from "@/features/connections/ConnectionsProvider";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <AuthProvider>
      <ConnectionsProvider>
        <ToastProvider>
          <Sidebar />
          <div className="ml-[100px] min-h-screen">
            <Topbar />
            <main className="px-8 pb-10">{children}</main>
          </div>
        </ToastProvider>
      </ConnectionsProvider>
    </AuthProvider>
  );
}
