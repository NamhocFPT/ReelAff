"use client";

import { CheckCircle2, CircleAlert, CircleDashed, PlugZap, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";

import { Button, Card } from "@/components/ui/Card";
import { Notice } from "@/components/ui/Feedback";
import { SubmitButton, TextField } from "@/components/ui/Form";
import { api } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import type { Integration, Provider } from "@/lib/types";

export const PROVIDER_COPY: Record<
  Provider,
  { title: string; subtitle: string; idLabel: string; secretLabel: string; help: string }
> = {
  shopee: {
    title: "Kết nối Shopee Affiliate",
    subtitle: "Dùng để tìm sản phẩm, tạo link aff kèm Sub ID và lấy báo cáo hoa hồng.",
    idLabel: "App ID",
    secretLabel: "Secret",
    help: "Lấy ở affiliate.shopee.vn → Open API sau khi tài khoản được duyệt.",
  },
  facebook: {
    title: "Kết nối Fanpage Facebook",
    subtitle: "Chỉ đăng Reels lên Fanpage qua Graph API, sau khi video được duyệt.",
    idLabel: "Page ID",
    secretLabel: "Page access token",
    help: "Token cần quyền pages_manage_posts, pages_read_engagement, pages_show_list.",
  },
};

function StatusLine({ it }: { it: Integration }) {
  if (!it.connected)
    return (
      <span className="flex items-center gap-2 text-muted">
        <CircleDashed size={16} /> Chưa kết nối
      </span>
    );
  if (it.last_status === "ok")
    return (
      <span className="flex items-center gap-2 text-green">
        <CheckCircle2 size={16} /> Hoạt động{it.display_name ? ` · ${it.display_name}` : ""}
      </span>
    );
  if (it.last_status === "error")
    return (
      <span className="flex items-center gap-2 text-danger">
        <CircleAlert size={16} /> Lỗi kết nối
      </span>
    );
  return (
    <span className="flex items-center gap-2 text-amber">
      <PlugZap size={16} /> Đã lưu, chưa kiểm tra
    </span>
  );
}

/** Thẻ nhập khoá API. Secret không bao giờ hiện lại — chỉ hiện dạng che ••••1234. */
export function IntegrationCard({
  integration,
  onChange,
}: {
  integration: Integration;
  onChange: (it: Integration) => void;
}) {
  const copy = PROVIDER_COPY[integration.provider];
  const [editing, setEditing] = useState(!integration.connected);
  const [busy, setBusy] = useState<"save" | "check" | "delete" | null>(null);
  const [msg, setMsg] = useState<{ kind: "error" | "success"; text: string } | null>(null);

  async function run(kind: "save" | "check" | "delete", fn: () => Promise<void>) {
    setBusy(kind);
    setMsg(null);
    try {
      await fn();
    } catch (e) {
      setMsg({ kind: "error", text: (e as Error).message });
    } finally {
      setBusy(null);
    }
  }

  function onSave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const id = String(form.get("public_id")).trim();
    const secret = String(form.get("secret")).trim();
    void run("save", async () => {
      const saved = await api.saveIntegration(integration.provider, id, secret);
      onChange(saved);
      setEditing(false);
      // Tự kiểm tra ngay sau khi lưu để người dùng biết khoá có đúng không.
      const res = await api.checkIntegration(integration.provider);
      onChange(res.integration);
      setMsg({ kind: res.ok ? "success" : "error", text: res.message });
    });
  }

  const check = () =>
    run("check", async () => {
      const res = await api.checkIntegration(integration.provider);
      onChange(res.integration);
      setMsg({ kind: res.ok ? "success" : "error", text: res.message });
    });

  const remove = () =>
    run("delete", async () => {
      await api.deleteIntegration(integration.provider);
      const all = await api.integrations();
      const next = all.find((i) => i.provider === integration.provider);
      if (next) onChange(next);
      setEditing(true);
      setMsg({ kind: "success", text: "Đã gỡ kết nối." });
    });

  const fromEnv = integration.source === "env";

  return (
    <Card title={copy.title} subtitle={copy.subtitle} className="lift">
      <div className="mb-5 text-sm">
        <StatusLine it={integration} />
      </div>

      {integration.connected && !editing && (
        <dl className="mb-5 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 rounded-2xl bg-surface-2 p-4 text-sm">
          <dt className="text-muted">{copy.idLabel}</dt>
          <dd className="font-medium">{integration.public_id}</dd>
          <dt className="text-muted">{copy.secretLabel}</dt>
          <dd className="font-mono tracking-wider" data-testid="secret-masked">
            {integration.secret_masked}
          </dd>
          {integration.last_checked_at && (
            <>
              <dt className="text-muted">Kiểm tra lúc</dt>
              <dd>{formatDateTime(integration.last_checked_at)}</dd>
            </>
          )}
          {fromEnv && (
            <>
              <dt className="text-muted">Nguồn</dt>
              <dd className="text-amber">File .env của máy (chế độ dev)</dd>
            </>
          )}
        </dl>
      )}

      {integration.last_status === "error" && integration.last_error && !msg && (
        <div className="mb-4">
          <Notice kind="error">{integration.last_error}</Notice>
        </div>
      )}
      {msg && (
        <div className="mb-4">
          <Notice kind={msg.kind}>{msg.text}</Notice>
        </div>
      )}

      {editing ? (
        <form onSubmit={onSave} className="space-y-4" autoComplete="off">
          <TextField
            label={copy.idLabel}
            name="public_id"
            required
            inputMode="numeric"
            defaultValue={fromEnv ? "" : (integration.public_id ?? "")}
          />
          <TextField
            label={copy.secretLabel}
            name="secret"
            type="password"
            required
            autoComplete="new-password"
            hint={`${copy.help} Khoá được mã hoá trước khi lưu và không hiển thị lại.`}
          />
          <div className="flex flex-wrap gap-3">
            <SubmitButton busy={busy === "save"}>{busy === "save" ? "Đang lưu & kiểm tra..." : "Lưu & kiểm tra"}</SubmitButton>
            {integration.connected && (
              <Button onClick={() => setEditing(false)}>Huỷ</Button>
            )}
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap gap-3">
          <Button variant="primary" onClick={check} disabled={busy !== null}>
            <PlugZap size={16} /> {busy === "check" ? "Đang kiểm tra..." : "Kiểm tra kết nối"}
          </Button>
          <Button onClick={() => setEditing(true)} disabled={busy !== null}>
            {fromEnv ? "Nhập khoá cho tài khoản" : "Thay khoá"}
          </Button>
          {!fromEnv && (
            <Button onClick={remove} disabled={busy !== null} className="text-danger">
              <Trash2 size={16} /> Gỡ kết nối
            </Button>
          )}
        </div>
      )}
    </Card>
  );
}
