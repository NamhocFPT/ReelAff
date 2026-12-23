"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { Card } from "@/components/ui/Card";
import { Notice } from "@/components/ui/Feedback";
import { SubmitButton, TextField } from "@/components/ui/Form";
import { LoadError, PageSkeleton } from "@/components/ui/PageState";
import { useAuth } from "@/features/auth/AuthProvider";
import { validatePassword } from "@/features/auth/AuthForms";
import { useConnections } from "@/features/connections/ConnectionsProvider";
import { HealthBadge, PROVIDER_NAME } from "@/features/connections/ConnectionStatus";
import { api, type ApiError } from "@/lib/api";
import type { Integration } from "@/lib/types";

import { BrandKitCard } from "@/features/brand/BrandKitCard";
import { ChannelProfileCard } from "@/features/brand/ChannelProfileCard";

import { IntegrationCard } from "./IntegrationCard";

const CORE = ["shopee", "facebook"] as const;
const STOCK = ["pexels", "pixabay"] as const;
const AI = ["anthropic"] as const;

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

const DAY_MS = 24 * 60 * 60 * 1000;

/** Tự kiểm tra lại (không chặn giao diện) các kết nối đã lâu hơn 24 giờ chưa kiểm tra. */
export function needsRecheck(it: Integration, now = Date.now()): boolean {
  if (!it.connected || it.source !== "account") return false;
  const at = it.last_check?.checked_at;
  if (!at) return true;
  return now - new Date(at.endsWith("Z") || at.includes("+") ? at : `${at}Z`).getTime() > DAY_MS;
}

function ConnectionSummary() {
  const { health } = useConnections();
  return (
    <div className="flex flex-wrap items-center gap-3 text-sm" aria-label="Tóm tắt kết nối">
      {CORE.map((p) => (
        <span key={p} className="flex items-center gap-2">
          <span className="text-muted">{PROVIDER_NAME[p]}</span>
          <HealthBadge health={health(p)} />
        </span>
      ))}
    </div>
  );
}

export function SettingsView() {
  const params = useSearchParams();
  const { items: data, update, checking, setChecking, refresh } = useConnections();
  const [error, setError] = useState<ApiError>();
  const autoChecked = useRef(false);

  useEffect(() => {
    // Danh sách lấy từ ConnectionsProvider; ở đây chỉ tải lại để bắt lỗi hiển thị.
    api.integrations().then(
      (xs) => xs.forEach(update),
      (e) => setError(e as ApiError),
    );
  }, [update]);

  useEffect(() => {
    if (!data || autoChecked.current) return;
    autoChecked.current = true;
    for (const it of data.filter((i) => needsRecheck(i))) {
      setChecking(it.provider, true);
      api
        .checkIntegration(it.provider)
        .then((r) => update(r.integration), () => undefined)
        .finally(() => setChecking(it.provider, false));
    }
  }, [data, update, setChecking]);

  const loading = !data;
  const cards = (providers: readonly string[]) =>
    (data ?? [])
      .filter((it) => providers.includes(it.provider))
      .sort((a, b) => providers.indexOf(a.provider) - providers.indexOf(b.provider))
      .map((it, i) => (
        <div key={it.provider} id={it.provider} className="scroll-mt-24" style={{ "--i": i } as React.CSSProperties}>
          <IntegrationCard
            integration={it}
            checking={!!checking[it.provider]}
            onChange={update}
            onChecking={(v) => setChecking(it.provider, v)}
          />
        </div>
      ));
  const reload = () => {
    setError(undefined);
    void refresh();
  };

  return (
    <div className="space-y-6">
      {params.get("welcome") && (
        <Notice kind="success">
          Tạo tài khoản thành công! Bước tiếp theo: gắn Shopee Affiliate và Fanpage bên dưới.
        </Notice>
      )}
      <section aria-label="Kết nối" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Kết nối API</h2>
          <ConnectionSummary />
        </div>
        {error ? (
          <LoadError error={error} onRetry={reload} />
        ) : loading || !data ? (
          <PageSkeleton cards={2} />
        ) : (
          <div className="stagger grid grid-cols-1 gap-6 xl:grid-cols-2">{cards(CORE)}</div>
        )}
      </section>
      <section id="brand" aria-label="Bộ nhận diện" className="scroll-mt-24">
        <BrandKitCard />
      </section>
      <section id="channel" aria-label="Hồ sơ kênh" className="scroll-mt-24">
        <span id="kenh" aria-hidden />
        <ChannelProfileCard />
      </section>
      <section id="ai" aria-label="AI viết nội dung" className="scroll-mt-24 space-y-4">
        <div>
          <h2 className="text-lg font-semibold">AI viết nội dung (không bắt buộc)</h2>
          <p className="text-sm text-muted">
            Có khoá Claude: Vẹt lên ý tưởng, viết kịch bản và chia cảnh bằng AI. Chưa có: dùng mẫu có sẵn. Phí tính theo
            token trên tài khoản Anthropic của bạn.
          </p>
        </div>
        {data && !error && <div className="stagger grid grid-cols-1 gap-6 xl:grid-cols-2">{cards(AI)}</div>}
      </section>
      <section id="stock" aria-label="Kho cảnh nền" className="scroll-mt-24 space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Kho cảnh nền (không bắt buộc)</h2>
          <p className="text-sm text-muted">
            Video/ảnh miễn phí làm nền mờ phía sau mẫu cảnh. Chỉ cần một trong hai kho.
          </p>
        </div>
        {data && !error && <div className="stagger grid grid-cols-1 gap-6 xl:grid-cols-2">{cards(STOCK)}</div>}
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
