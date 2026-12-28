"use client";

import { ChevronDown, PlugZap, ShieldCheck, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";

import { Button, Card } from "@/components/ui/Card";
import { Notice } from "@/components/ui/Feedback";
import { SubmitButton, TextField } from "@/components/ui/Form";
import { useToast } from "@/components/ui/Toast";
import { healthOf } from "@/features/connections/ConnectionsProvider";
import { HealthBadge } from "@/features/connections/ConnectionStatus";
import { api } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import type { CheckResult, Integration, Provider } from "@/lib/types";

export const PROVIDER_COPY: Record<
  Provider,
  { title: string; subtitle: string; idLabel: string; secretLabel: string; help: string; helpUrl: string; keyOnly?: boolean }
> = {
  shopee: {
    title: "Shopee Affiliate",
    subtitle: "Tìm sản phẩm, tạo link aff kèm Sub ID và lấy báo cáo hoa hồng.",
    idLabel: "App ID",
    secretLabel: "Secret",
    helpUrl: "https://affiliate.shopee.vn",
    help: "Lấy ở affiliate.shopee.vn → Open API sau khi tài khoản được duyệt.",
  },
  facebook: {
    title: "Fanpage Facebook",
    subtitle: "Đăng Reels lên Fanpage qua Graph API, chỉ sau khi video được duyệt.",
    idLabel: "Page ID",
    secretLabel: "Page access token",
    helpUrl: "https://developers.facebook.com/tools/explorer/",
    help: "Token cần quyền pages_manage_posts, pages_read_engagement, pages_show_list.",
  },
  pexels: {
    title: "Pexels",
    subtitle: "Kho video/ảnh miễn phí làm cảnh nền phía sau mẫu cảnh.",
    idLabel: "",
    secretLabel: "API key",
    helpUrl: "https://www.pexels.com/api/",
    help: "Lấy miễn phí ở pexels.com/api → đăng nhập → Your API Key.",
    keyOnly: true,
  },
  pixabay: {
    title: "Pixabay",
    subtitle: "Kho video/ảnh miễn phí thứ hai, dùng khi Pexels không có cảnh hợp.",
    idLabel: "",
    secretLabel: "API key",
    helpUrl: "https://pixabay.com/api/docs/",
    help: "Lấy miễn phí ở pixabay.com/api/docs (đăng nhập, key nằm ở mục Parameters).",
    keyOnly: true,
  },
  anthropic: {
    title: "Claude (Anthropic)",
    subtitle: "Để Vẹt lên ý tưởng, viết kịch bản và chia cảnh bằng AI.",
    idLabel: "",
    secretLabel: "API key",
    helpUrl: "https://platform.claude.com/settings/keys",
    help: "Tạo ở platform.claude.com → API keys (khoá bắt đầu bằng sk-ant-). Tính phí theo token trên tài khoản Anthropic của bạn.",
    keyOnly: true,
  },
  gemini: {
    title: "Gemini (Google AI Studio)",
    subtitle: "AI lên ý tưởng, viết kịch bản, tự động tạo video. Có gói miễn phí.",
    idLabel: "",
    secretLabel: "API key",
    helpUrl: "https://aistudio.google.com/apikey",
    help: "Tạo miễn phí ở aistudio.google.com/apikey (khoá mới bắt đầu bằng AQ., khoá cũ bắt đầu bằng AIza; khoá vừa tạo cần ~1 phút để kích hoạt). Gói miễn phí có giới hạn số lần gọi mỗi phút / mỗi ngày.",
    keyOnly: true,
  },
  youtube: {
    title: "YouTube Data API (xu hướng)",
    subtitle: "Chỉ đọc video thịnh hành công khai ở Việt Nam để học và xoay mới nội dung. Không tải video.",
    idLabel: "",
    secretLabel: "API key",
    helpUrl: "https://console.cloud.google.com/apis/library/youtube.googleapis.com",
    help: "Google Cloud → chọn dự án → bật \"YouTube Data API v3\" → Credentials → Create credentials → API key (thường bắt đầu bằng AIza). Miễn phí 10.000 đơn vị/ngày: xem thịnh hành tốn 1, tìm theo từ khoá tốn 101.",
    keyOnly: true,
  },
};

/** Kiểm tra nhanh trên trình duyệt trước khi gửi (backend vẫn kiểm tra lại). */
export function validateCredentials(id: string, secret: string, keyOnly = false): string | null {
  if (!keyOnly) {
    if (!id) return "Vui lòng nhập ID";
    if (!/^\d+$/.test(id)) return "ID chỉ gồm chữ số (không có chữ, dấu cách hay ký tự khác)";
    if (id.length < 3) return "ID quá ngắn";
  }
  if (!secret) return "Vui lòng nhập khoá bí mật";
  if (/\s/.test(secret)) return "Khoá bí mật không được chứa khoảng trắng hoặc xuống dòng";
  if (secret.length < 8) return "Khoá bí mật quá ngắn (ít nhất 8 ký tự)";
  return null;
}

/** Khung kết quả kiểm tra: xanh = thành công, vàng = cần chú ý, đỏ = lỗi (kèm cách khắc phục). */
export function CheckResultPanel({ result }: { result: CheckResult }) {
  const tone =
    result.status === "ok"
      ? "border-green/30 bg-green/5"
      : result.status === "warning"
        ? "border-amber/30 bg-amber/5"
        : "border-danger/30 bg-danger/5";
  const titleCls = result.status === "ok" ? "text-green" : result.status === "warning" ? "text-amber" : "text-danger";
  return (
    <div data-testid="check-result" data-status={result.status} className={`animate-pop space-y-3 rounded-2xl border p-4 text-sm ${tone}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className={`font-semibold ${titleCls}`}>{result.message}</p>
        <p className="text-xs text-muted">
          {formatDateTime(result.checked_at)} · {result.latency_ms} ms
        </p>
      </div>
      {result.hint && (
        <p>
          <span className="font-semibold">Cách khắc phục: </span>
          {result.hint}
        </p>
      )}
      {result.details.length > 0 && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs">
          {result.details.map((d) => (
            <div key={d.label} className="contents">
              <dt className="text-muted">{d.label}</dt>
              <dd className="break-words">{d.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {(result.code || result.raw_error) && result.status !== "ok" && (
        <details className="group text-xs text-muted">
          <summary className="flex cursor-pointer list-none items-center gap-1 hover:text-text">
            <ChevronDown size={14} className="transition-transform group-open:rotate-180" /> Chi tiết kỹ thuật
          </summary>
          <p className="mt-2 font-mono break-all">
            {result.code && <>Mã: {result.code}<br /></>}
            {result.raw_error}
          </p>
        </details>
      )}
    </div>
  );
}

const TOAST_KIND = { ok: "success", warning: "warning", error: "error" } as const;

/** Thẻ gắn khoá API. Secret không bao giờ hiện lại — chỉ hiện dạng che ••••1234. */
export function IntegrationCard({
  integration,
  checking = false,
  onChange,
  onChecking = () => {},
}: {
  integration: Integration;
  checking?: boolean;
  onChange: (it: Integration) => void;
  onChecking?: (v: boolean) => void;
}) {
  const copy = PROVIDER_COPY[integration.provider];
  const toast = useToast();
  const [editing, setEditing] = useState(!integration.connected);
  const [busy, setBusy] = useState<"save" | "force" | "check" | "delete" | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  // Kết quả lần thử khoá mới bị từ chối (chưa lưu) — để người dùng sửa hoặc "vẫn lưu".
  const [rejected, setRejected] = useState<{ result: CheckResult; id: string; secret: string } | null>(null);

  const fromEnv = integration.source === "env";
  const health = healthOf(integration, checking || busy === "check" || busy === "save");
  const shown = rejected?.result ?? integration.last_check;

  function notify(r: CheckResult) {
    toast({ kind: TOAST_KIND[r.status], title: `${copy.title}: ${r.message}`, body: r.hint ?? undefined });
  }

  async function save(id: string, secret: string, force: boolean) {
    setBusy(force ? "force" : "save");
    onChecking(true);
    setFormError(null);
    try {
      const res = await api.saveIntegration(integration.provider, id, secret, force);
      notify(res.result);
      if (res.saved) {
        setRejected(null);
        setEditing(false);
        onChange(res.integration);
      } else {
        setRejected({ result: res.result, id, secret });
      }
    } catch (e) {
      setFormError((e as Error).message);
    } finally {
      setBusy(null);
      onChecking(false);
    }
  }

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const id = String(form.get("public_id") ?? "").trim();
    const secret = String(form.get("secret") ?? "").trim();
    const err = validateCredentials(id, secret, copy.keyOnly);
    if (err) return setFormError(err);
    void save(id, secret, false);
  }

  async function check() {
    setBusy("check");
    onChecking(true);
    try {
      const res = await api.checkIntegration(integration.provider);
      onChange(res.integration);
      notify(res.result);
    } catch (e) {
      toast({ kind: "error", title: (e as Error).message });
    } finally {
      setBusy(null);
      onChecking(false);
    }
  }

  async function remove() {
    if (!window.confirm(`Gỡ kết nối ${copy.title}? Khoá đã lưu sẽ bị xoá khỏi máy.`)) return;
    setBusy("delete");
    try {
      await api.deleteIntegration(integration.provider);
      const next = (await api.integrations()).find((i) => i.provider === integration.provider);
      if (next) onChange(next);
      setEditing(true);
      setRejected(null);
      toast({ kind: "success", title: `Đã gỡ kết nối ${copy.title}` });
    } catch (e) {
      toast({ kind: "error", title: (e as Error).message });
    } finally {
      setBusy(null);
    }
  }

  const locked = busy !== null || checking;

  return (
    <Card
      title={copy.title}
      subtitle={copy.subtitle}
      action={<HealthBadge health={rejected ? "error" : health} />}
      className="lift"
    >
      <div className="space-y-5">
        {integration.connected && !editing && (
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 rounded-2xl bg-surface-2 p-4 text-sm">
            {!copy.keyOnly && (
              <>
                <dt className="text-muted">{copy.idLabel}</dt>
                <dd className="font-medium">{integration.public_id}</dd>
              </>
            )}
            <dt className="text-muted">{copy.secretLabel}</dt>
            <dd className="font-mono tracking-wider" data-testid="secret-masked">
              {integration.secret_masked}
            </dd>
            {integration.display_name && (
              <>
                <dt className="text-muted">Tên</dt>
                <dd>{integration.display_name}</dd>
              </>
            )}
            <dt className="text-muted">Kiểm tra lần cuối</dt>
            <dd>{integration.last_check ? formatDateTime(integration.last_check.checked_at) : "Chưa kiểm tra"}</dd>
            {fromEnv && (
              <>
                <dt className="text-muted">Nguồn</dt>
                <dd className="text-amber">File .env của máy (chế độ dev)</dd>
              </>
            )}
          </dl>
        )}

        {shown && <CheckResultPanel result={shown} />}

        {editing ? (
          <form onSubmit={onSubmit} className="space-y-4" autoComplete="off" noValidate>
            {formError && <Notice kind="error">{formError}</Notice>}
            {!copy.keyOnly && (
              <TextField
                label={copy.idLabel}
                name="public_id"
                required
                inputMode="numeric"
                defaultValue={rejected?.id ?? (fromEnv ? "" : (integration.public_id ?? ""))}
              />
            )}
            <TextField
              label={copy.secretLabel}
              name="secret"
              type="password"
              required
              autoComplete="new-password"
              hint={
                <>
                  {copy.help}{" "}
                  <a href={copy.helpUrl} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                    Mở trang lấy khoá ↗
                  </a>{" "}
                  <ShieldCheck size={12} className="inline text-green" /> Khoá được kiểm tra trước khi
                  lưu, mã hoá trên máy và không hiển thị lại.
                </>
              }
            />
            <div className="flex flex-wrap gap-3">
              <SubmitButton busy={busy === "save"}>{busy === "save" ? "Đang kiểm tra…" : "Kiểm tra & lưu"}</SubmitButton>
              {rejected && (
                <Button
                  disabled={locked}
                  onClick={() => void save(rejected.id, rejected.secret, true)}
                  title="Dùng khi chắc chắn khoá đúng (vd. Shopee chưa duyệt hoặc mạng lỗi tạm thời)"
                >
                  {busy === "force" ? "Đang lưu…" : "Vẫn lưu khoá này"}
                </Button>
              )}
              {integration.connected && (
                <Button
                  disabled={locked}
                  onClick={() => {
                    setEditing(false);
                    setRejected(null);
                    setFormError(null);
                  }}
                >
                  Huỷ
                </Button>
              )}
            </div>
          </form>
        ) : (
          <div className="flex flex-wrap gap-3">
            <Button variant="primary" onClick={() => void check()} disabled={locked}>
              <PlugZap size={16} className={busy === "check" || checking ? "animate-pulse" : ""} />
              {busy === "check" || checking ? "Đang kiểm tra…" : "Kiểm tra kết nối"}
            </Button>
            <Button onClick={() => setEditing(true)} disabled={locked}>
              {fromEnv ? "Nhập khoá cho tài khoản" : "Thay khoá"}
            </Button>
            {!fromEnv && (
              <Button onClick={() => void remove()} disabled={locked} className="text-danger">
                <Trash2 size={16} /> Gỡ kết nối
              </Button>
            )}
          </div>
        )}
      </div>
    </Card>
  );
}
