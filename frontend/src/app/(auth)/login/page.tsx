import { Suspense } from "react";

import { LoginForm } from "@/features/auth/AuthForms";

export const metadata = { title: "Đăng nhập — ReelAff" };

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
