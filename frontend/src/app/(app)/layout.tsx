import { Suspense, type ReactNode } from "react";

import { ArrivalFocus } from "@/components/layout/ArrivalFocus";

import { HubTabs } from "@/components/layout/HubTabs";
import { Shortcuts } from "@/components/layout/Shortcuts";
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
          {/* Thanh bên dính theo màn hình; nội dung co giãn (min-w-0) và giới hạn bề ngang để không trải dài. */}
          <div className="flex min-h-screen">
            <Sidebar />
            <div className="flex min-w-0 flex-1 flex-col">
              <Topbar />
              <main className="mx-auto w-full min-w-0 max-w-[1440px] px-4 pb-10 md:px-8">
                <HubTabs />
                {children}
              </main>
            </div>
          </div>
          <Shortcuts />
          <Suspense fallback={null}>
            <ArrivalFocus />
          </Suspense>
        </ToastProvider>
      </ConnectionsProvider>
    </AuthProvider>
  );
}
