"use client";

import { Copy, KeyRound } from "lucide-react";
import { useState } from "react";
import { Button, Card } from "@/components/ui/Card";
import { useToast } from "@/components/ui/Toast";
import { api } from "@/lib/api";
import type { McpState } from "@/lib/types";
import { useApi } from "@/lib/useApi";

function configJson(s: McpState, token: string) {
  return JSON.stringify(
    { mcpServers: { reelaff: { command: s.server.command, args: s.server.args, env: { REELAFF_URL: s.server.url, REELAFF_TOKEN: token } } } },
    null,
    2,
  );
}

export function McpCard() {
  const toast = useToast();
  const state = useApi(api.mcpState);
  const [fresh, setFresh] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const s = state.data && Array.isArray(state.data.tokens) ? state.data : null;

  async function create() {
    setBusy(true);
    try {
      const r = await api.createMcpToken("Claude Desktop");
      state.setData(() => r);
      setFresh(r.created?.token ?? null);
    } catch (err) {
      toast({ kind: "error", title: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  async function revoke(id: number) {
    try {
      const r = await api.revokeMcpToken(id);
      state.setData(() => r);
      toast({ kind: "success", title: "Đã thu hồi mã" });
    } catch (err) {
      toast({ kind: "error", title: (err as Error).message });
    }
  }

  return (
    <Card title="Claude Desktop (MCP cục bộ)" subtitle="Cho Claude trên máy tính xem và tạo video ReelAff bằng lời nói, ví dụ: “tạo 3 video từ 3 sản phẩm mới nhất”. Chỉ chạy trên máy này.">
      {!s ? (
        <p className="text-sm text-muted">{state.error ? "Không tải được." : "Đang tải…"}</p>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="min-w-0">
              <p className="mb-1 text-sm font-medium">Claude được làm</p>
              <ul className="list-disc space-y-0.5 pl-5 text-sm text-muted">
                {s.tools.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </div>
            <div className="min-w-0">
              <p className="mb-1 text-sm font-medium">Claude không được làm</p>
              <p className="text-sm text-muted">{s.blocked} Các bước đó luôn do bạn bấm trong ReelAff.</p>
            </div>
          </div>
          {fresh && (
            <div className="min-w-0 space-y-2 rounded-2xl border border-primary/40 p-3" role="status">
              <p className="text-sm font-medium">Mã mới, chỉ hiện một lần. Chép ngay đoạn cấu hình bên dưới.</p>
              <ol className="list-decimal space-y-0.5 pl-5 text-xs text-muted">
                <li>Mở Claude Desktop → Settings → Developer → Edit Config (tệp claude_desktop_config.json).</li>
                <li>Dán đoạn dưới đây (gộp vào mục mcpServers nếu đã có), lưu lại rồi mở lại Claude Desktop.</li>
                <li>ReelAff phải đang chạy (cổng 8000) khi bạn nhờ Claude.</li>
              </ol>
              <pre className="max-h-56 max-w-full overflow-auto whitespace-pre-wrap break-all rounded-xl bg-surface-2 p-3 text-xs" aria-label="Cấu hình Claude Desktop">
                {configJson(s, fresh)}
              </pre>
              <div className="flex flex-wrap gap-2">
                <Button
                  onClick={() => {
                    void navigator.clipboard?.writeText(configJson(s, fresh));
                    toast({ kind: "success", title: "Đã chép cấu hình" });
                  }}
                >
                  <Copy size={15} aria-hidden /> Chép cấu hình
                </Button>
                <Button onClick={() => setFresh(null)}>Đã chép xong, ẩn mã</Button>
              </div>
            </div>
          )}
          {s.tokens.length > 0 && (
            <ul className="divide-y divide-border text-sm" aria-label="Mã truy cập">
              {s.tokens.map((t) => (
                <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 py-2">
                  <span className="min-w-0">
                    <span className="font-medium">{t.name}</span> <code className="text-xs text-muted">{t.prefix}…</code>
                    <span className="block text-xs text-muted">
                      Tạo {new Date(t.created_at).toLocaleDateString("vi-VN")}
                      {t.last_used_at ? ` · dùng lần cuối ${new Date(t.last_used_at).toLocaleString("vi-VN")}` : " · chưa dùng"}
                    </span>
                  </span>
                  <Button onClick={() => void revoke(t.id)}>Thu hồi</Button>
                </li>
              ))}
            </ul>
          )}
          <Button variant="primary" disabled={busy || s.tokens.length >= 5} onClick={() => void create()}>
            <KeyRound size={15} aria-hidden /> Tạo mã cho Claude Desktop
          </Button>
          <p className="text-xs text-muted">Mã chỉ dùng được từ chính máy này (127.0.0.1). Mất máy hoặc lộ mã thì bấm Thu hồi.</p>
        </div>
      )}
    </Card>
  );
}
