"use client";

import { useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";

import { Card } from "@/components/ui/Card";
import { Notice } from "@/components/ui/Feedback";
import { SubmitButton, TextField } from "@/components/ui/Form";
import { LoadError, PageSkeleton } from "@/components/ui/PageState";
import { useAuth } from "@/features/auth/AuthProvider";
import { validatePassword } from "@/features/auth/AuthForms";
import { api } from "@/lib/api";
import type { Integration } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import { IntegrationCard } from "./IntegrationCard";

const RULES = [
  "Chỉ đăng lên Fanpage qua Graph API (không đăng trang cá nhân/nhóm).",
  "Tối đa 2–3 Reels mỗi ngày.",
  "Link affiliate đặt ở bình luận đầu tiên.",
  "Mọi video phải được người duyệt trước khi đăng.",
  "Chỉ dùng giọng preset của VieNeu-TTS, không nhân bản giọng người thật.",
];

type Msg = { kind: "error" | "success"; text: string } | null;

function ProfileCard() {
  const { user, setUser } = useAuth();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const name = String(new FormData(e.currentTarget).get("name")).trim();
    if (!name) return setMsg({ kind: "error", text: "Vui lòng nhập tên hiển thị" });
    setBusy(true);
    setMsg(null);
    try {
      setUser(await api.updateProfile(name));
      setMsg({ kind: "success", text: "Đã lưu hồ sơ." });
    } catch (err) {
      setMsg({ kind: "error", text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Hồ sơ" subtitle={user ? `Đăng nhập bằng ${user.email}` : undefined}>
      <form onSubmit={onSubmit} className="space-y-4">
        {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
        <TextField label="Tên hiển thị" name="name" defaultValue={user?.name} key={user?.name} required />
        <SubmitButton busy={busy}>Lưu hồ sơ</SubmitButton>
      </form>
    </Card>
  );
}

function PasswordCard() {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    const form = new FormData(formEl);
    const next = String(form.get("new_password"));
    const err = validatePassword(next);
    if (err) return setMsg({ kind: "error", text: err });
    if (next !== form.get("confirm")) return setMsg({ kind: "error", text: "Mật khẩu nhập lại không khớp" });
    setBusy(true);
    setMsg(null);
    try {
      await api.changePassword(String(form.get("current_password")), next);
      formEl.reset();
      setMsg({ kind: "success", text: "Đã đổi mật khẩu. Các phiên đăng nhập khác đã bị đăng xuất." });
    } catch (e2) {
      setMsg({ kind: "error", text: (e2 as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Đổi mật khẩu">
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
        <TextField label="Mật khẩu hiện tại" name="current_password" type="password" autoComplete="current-password" required />
        <TextField label="Mật khẩu mới" name="new_password" type="password" autoComplete="new-password" required />
        <TextField label="Nhập lại mật khẩu mới" name="confirm" type="password" autoComplete="new-password" required />
        <SubmitButton busy={busy}>Đổi mật khẩu</SubmitButton>
      </form>
    </Card>
  );
}

export function SettingsView() {
  const params = useSearchParams();
  const { data, error, loading, reload, setData } = useApi(api.integrations);
  const update = (it: Integration) =>
    setData((prev) => prev?.map((p) => (p.provider === it.provider ? it : p)));

  return (
    <div className="space-y-6">
      {params.get("welcome") && (
        <Notice kind="success">
          Tạo tài khoản thành công! Bước tiếp theo: gắn Shopee Affiliate và Fanpage bên dưới.
        </Notice>
      )}
      <section aria-label="Kết nối" className="space-y-4">
        <h2 className="text-lg font-semibold">Kết nối API</h2>
        {error ? (
          <LoadError error={error} onRetry={reload} />
        ) : loading || !data ? (
          <PageSkeleton cards={2} />
        ) : (
          <div className="stagger grid grid-cols-1 gap-6 xl:grid-cols-2">
            {data.map((it, i) => (
              <div key={it.provider} style={{ "--i": i } as React.CSSProperties}>
                <IntegrationCard integration={it} onChange={update} />
              </div>
            ))}
          </div>
        )}
      </section>
      <section aria-label="Tài khoản" className="space-y-4">
        <h2 className="text-lg font-semibold">Tài khoản</h2>
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <ProfileCard />
          <PasswordCard />
        </div>
      </section>
      <Card title="Quy tắc cứng" subtitle="Hệ thống luôn áp dụng, không tắt được.">
        <ul className="list-disc space-y-2 pl-5 text-sm">
          {RULES.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
