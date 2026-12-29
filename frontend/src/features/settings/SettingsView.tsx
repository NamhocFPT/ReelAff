"use client";

import { Check, Search } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";

import { Card } from "@/components/ui/Card";
import { Notice, Skeleton } from "@/components/ui/Feedback";
import { SubmitButton, TextField } from "@/components/ui/Form";
import { LoadError, PageSkeleton } from "@/components/ui/PageState";
import { useToast } from "@/components/ui/Toast";
import { useAuth } from "@/features/auth/AuthProvider";
import { validatePassword } from "@/features/auth/AuthForms";
import { BrandKitCard } from "@/features/brand/BrandKitCard";
import { ChannelProfileCard } from "@/features/brand/ChannelProfileCard";
import { useConnections } from "@/features/connections/ConnectionsProvider";
import { HealthBadge, PROVIDER_NAME } from "@/features/connections/ConnectionStatus";
import { setOnboardingDismissed } from "@/features/onboarding/OnboardingChecklist";
import { api, type ApiError } from "@/lib/api";
import type { Integration, Onboarding } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import { DirtyProvider, UnsavedBadge, useDirty, useDirtyMap } from "./dirty";
import { AiProviderCard } from "./AiProviderCard";
import { BrandDnaCard } from "./BrandDnaCard";
import { IntegrationCard } from "./IntegrationCard";
import { AiCostCard } from "./AiCostCard";
import { McpCard } from "./McpCard";
import { isTab, resolveSection, searchSections, settingsHref, TABS, type SettingsTab } from "./sections";

const RULES = [
  "Chỉ đăng lên Fanpage qua Graph API (không đăng trang cá nhân/nhóm).",
  "Tối đa 2–3 Reels mỗi ngày (trần cứng 3).",
  "Link affiliate đặt ở bình luận đầu tiên, không trong caption hay lời đọc.",
  "Mọi video phải được người duyệt trước khi đăng.",
  "Chỉ dùng giọng preset của VieNeu-TTS, không nhân bản giọng người thật.",
];

/** Phần nào nằm ở tab nào (để chấm "chưa lưu" trên tab). */
const DIRTY_TAB: Record<string, SettingsTab> = { profile: "account", password: "account", channel: "brand", brand: "brand", queue: "publishing" };

type Msg = { kind: "error" | "success"; text: string } | null;
const selectCls = "w-full rounded-2xl bg-surface-2 px-4 py-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary";

function Section({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-28">
      {children}
    </section>
  );
}

function ProfileCard() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const [name, setName] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const value = name ?? user?.name ?? "";
  const dirty = name !== null && name !== user?.name;
  const err = dirty && !value.trim() ? "Vui lòng nhập tên hiển thị" : null;
  useDirty("profile", dirty);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!value.trim()) return;
    setBusy(true);
    try {
      setUser(await api.updateProfile(value.trim()));
      setName(null);
      toast({ kind: "success", title: "Đã lưu hồ sơ" });
    } catch (e2) {
      toast({ kind: "error", title: (e2 as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Hồ sơ" subtitle={user ? `Đăng nhập bằng ${user.email}` : undefined} action={<UnsavedBadge show={dirty} />}>
      <form onSubmit={onSubmit} className="space-y-4">
        <TextField label="Tên hiển thị" name="name" value={value} maxLength={80} error={err} onChange={(e) => setName(e.target.value)} required />
        <div className="flex items-center gap-3">
          <SubmitButton busy={busy}>Lưu hồ sơ</SubmitButton>
          {dirty && (
            <button type="button" className="text-sm text-muted hover:text-text" onClick={() => setName(null)}>
              Bỏ thay đổi
            </button>
          )}
        </div>
      </form>
    </Card>
  );
}

function PasswordCard() {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const [touched, setTouched] = useState(false);
  useDirty("password", touched);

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
      setTouched(false);
      setMsg({ kind: "success", text: "Đã đổi mật khẩu. Các phiên đăng nhập khác đã bị đăng xuất." });
    } catch (e2) {
      setMsg({ kind: "error", text: (e2 as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Đổi mật khẩu" action={<UnsavedBadge show={touched} />}>
      <form onSubmit={onSubmit} onChange={() => setTouched(true)} className="space-y-4" noValidate>
        {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
        <TextField label="Mật khẩu hiện tại" name="current_password" type="password" autoComplete="current-password" required />
        <TextField label="Mật khẩu mới" name="new_password" type="password" autoComplete="new-password" required />
        <TextField label="Nhập lại mật khẩu mới" name="confirm" type="password" autoComplete="new-password" required />
        <SubmitButton busy={busy}>Đổi mật khẩu</SubmitButton>
      </form>
    </Card>
  );
}

/** Số Reel/ngày, khoảng cách, tạm dừng: cùng dữ liệu với trang Hàng đợi đăng. */
function PublishingCard() {
  const toast = useToast();
  const { data, error, reload } = useApi(api.queue);
  const [form, setForm] = useState<{ posts_per_day: number; min_gap_hours: number; paused: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const saved = data ? { posts_per_day: data.posts_per_day, min_gap_hours: data.min_gap_hours, paused: data.paused } : null;
  const value = form ?? saved;
  const dirty = !!form && !!saved && JSON.stringify(form) !== JSON.stringify(saved);
  useDirty("queue", dirty);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!form) return;
    setBusy(true);
    try {
      await api.queueSettings(form);
      await reload();
      setForm(null);
      toast({ kind: "success", title: "Đã lưu cài đặt đăng bài" });
    } catch (e2) {
      toast({ kind: "error", title: (e2 as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Hàng đợi đăng" subtitle="Áp dụng cho bộ hẹn giờ tự đăng Reels." action={<UnsavedBadge show={dirty} />}>
      {error && !data ? (
        <LoadError error={error} onRetry={reload} />
      ) : !value || !data ? (
        <Skeleton className="h-32" />
      ) : (
        <form onSubmit={save} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-2">
              <span className="text-sm text-muted">Tối đa Reel mỗi ngày</span>
              <select aria-label="Tối đa Reel mỗi ngày" className={selectCls} value={value.posts_per_day} onChange={(e) => setForm({ ...value, posts_per_day: Number(e.target.value) })}>
                {Array.from({ length: data.hard_cap }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    {n} Reel{n === 2 ? " (khuyên dùng)" : ""}
                  </option>
                ))}
              </select>
              <span className="block text-xs text-muted">Trần cứng {data.hard_cap}/ngày, không vượt được.</span>
            </label>
            <label className="block space-y-2">
              <span className="text-sm text-muted">Hai Reel cách nhau ít nhất</span>
              <select aria-label="Hai Reel cách nhau ít nhất" className={selectCls} value={value.min_gap_hours} onChange={(e) => setForm({ ...value, min_gap_hours: Number(e.target.value) })}>
                {[0, 1, 2, 3, 4, 6].map((n) => (
                  <option key={n} value={n}>
                    {n} giờ{n === 3 ? " (khuyên dùng)" : ""}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={value.paused} onChange={(e) => setForm({ ...value, paused: e.target.checked })} />
            Tạm dừng tự đăng (giữ nguyên lịch hẹn)
          </label>
          <p className="text-xs text-muted">
            Fanpage:{" "}
            {data.facebook.connected ? <span className="text-green">{data.facebook.name || "đã kết nối"}</span> : <span className="text-amber">chưa kết nối, video hẹn giờ sẽ chờ</span>} ·{" "}
            <Link href="/queue" className="text-primary hover:underline">
              Mở Hàng đợi đăng
            </Link>
          </p>
          <div className="flex items-center gap-3">
            <SubmitButton busy={busy}>Lưu cài đặt đăng bài</SubmitButton>
            {dirty && (
              <button type="button" className="text-sm text-muted hover:text-text" onClick={() => setForm(null)}>
                Bỏ thay đổi
              </button>
            )}
          </div>
        </form>
      )}
    </Card>
  );
}

function StorageCard() {
  return (
    <Card title="Nơi lưu dữ liệu" subtitle="Mọi thứ nằm trên máy của bạn.">
      <ul className="list-disc space-y-2 pl-5 text-sm text-muted">
        <li>
          Cơ sở dữ liệu SQLite: <code className="text-text">backend/reelaff.db</code>. Video, giọng đọc, ảnh: <code className="text-text">backend/data/media/</code>.
        </li>
        <li>Khoá API được mã hoá (Fernet) bằng khoá riêng của máy, chỉ hiện dạng che, chỉ gửi tới đúng dịch vụ của khoá đó.</li>
        <li>
          Sao lưu: tắt backend rồi chép file <code className="text-text">reelaff.db</code> và thư mục <code className="text-text">data/</code>.
        </li>
        <li>
          Video cũ: lưu trữ ở{" "}
          <Link href="/videos?tab=archived" className="text-primary hover:underline">
            Kho video → Lưu trữ
          </Link>{" "}
          (video đã đăng không xoá được, để giữ báo cáo).
        </li>
      </ul>
      <button type="button" onClick={() => setOnboardingDismissed(false)} className="mt-4 text-sm text-primary hover:underline">
        Hiện lại danh sách “Bắt đầu” ở Tổng quan
      </button>
    </Card>
  );
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Khoá AI tính tiền mỗi lần gọi: chỉ kiểm tra khi lưu hoặc bấm "Kiểm tra", không tự kiểm. */
const PAID_AI = new Set(["gemini", "anthropic"]);

/** Tự kiểm tra lại (không chặn giao diện) các kết nối miễn phí đã lâu hơn 24 giờ chưa kiểm tra. */
export function needsRecheck(it: Integration, now = Date.now()): boolean {
  if (!it.connected || it.source !== "account" || PAID_AI.has(it.provider)) return false;
  const at = it.last_check?.checked_at;
  if (!at) return true;
  return now - new Date(at.endsWith("Z") || at.includes("+") ? at : `${at}Z`).getTime() > DAY_MS;
}

/** Mức độ sẵn sàng: các việc bắt buộc / tuỳ chọn, bấm để tới đúng mục. */
export function Readiness({ data, onPick }: { data: Onboarding | undefined; onPick?: (anchor: string) => void }) {
  if (!data) return <Skeleton className="h-[92px] rounded-[24px]" />;
  const items = data.items.filter((i) => i.key !== "first_video" && i.key !== "account");
  const req = items.filter((i) => !i.optional);
  const doneReq = req.filter((i) => i.done).length;
  const pct = Math.round((doneReq / Math.max(req.length, 1)) * 100);
  return (
    <section aria-labelledby="ready-h" className="rounded-[24px] bg-surface p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="ready-h" className="font-semibold">
          Mức độ sẵn sàng{" "}
          <span className="text-muted">
            · {doneReq}/{req.length} việc bắt buộc
          </span>
        </h2>
        <p className={`text-sm ${pct === 100 ? "text-green" : "text-amber"}`}>{pct === 100 ? "Sẵn sàng tự đăng Reels" : "Chưa đủ để tự đăng Reels"}</p>
      </div>
      <div className="my-3 h-2 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-label="Mức độ sẵn sàng" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${pct}%` }} />
      </div>
      <ul className="flex flex-wrap gap-2">
        {items.map((i) => {
          const anchor = i.href.split("#")[1] ?? "";
          return (
            <li key={i.key}>
              <a
                href={settingsHref(anchor)}
                onClick={(e) => {
                  if (!onPick) return;
                  e.preventDefault();
                  onPick(anchor);
                }}
                title={i.hint}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs ${i.done ? "bg-green/15 text-green" : i.optional ? "bg-surface-2 text-muted" : "bg-amber/15 text-amber"}`}
              >
                {i.done && <Check size={12} strokeWidth={3} aria-hidden />}
                {i.label}
                {i.optional && !i.done ? " (tuỳ chọn)" : ""}
                <span className="sr-only">{i.done ? " — xong" : " — chưa xong"}</span>
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function SettingsSearch({ onPick }: { onPick: (id: string) => void }) {
  const [q, setQ] = useState("");
  const results = searchSections(q);
  const pick = (id: string) => {
    onPick(id);
    setQ("");
  };
  return (
    <div className="relative">
      <Search size={15} className="absolute left-3 top-3 text-muted" aria-hidden />
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && results[0] && pick(results[0].id)}
        placeholder="Tìm cài đặt (vd: token, màu)…"
        aria-label="Tìm trong cài đặt"
        className="w-full rounded-full bg-surface-2 py-2.5 pl-9 pr-4 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary"
      />
      {q && (
        <ul aria-label="Kết quả tìm cài đặt" className="absolute inset-x-0 top-12 z-20 overflow-hidden rounded-2xl bg-surface shadow-xl ring-1 ring-surface-2">
          {results.length === 0 ? (
            <li className="px-4 py-3 text-sm text-muted">Không thấy mục nào khớp</li>
          ) : (
            results.map((r) => (
              <li key={r.id}>
                <button type="button" onClick={() => pick(r.id)} className="flex w-full justify-between gap-3 px-4 py-2.5 text-left text-sm hover:bg-surface-2">
                  <span>{r.title}</span>
                  <span className="text-xs text-muted">{TABS.find((t) => t.key === r.tab)?.label}</span>
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}

function ConnSummary({ provider }: { provider: "facebook" | "shopee" }) {
  const { health } = useConnections();
  return (
    <span className="flex items-center gap-2">
      <span className="text-muted">{PROVIDER_NAME[provider]}</span>
      <HealthBadge health={health(provider)} />
    </span>
  );
}

function initialTab(param: string | null, welcome: boolean): SettingsTab {
  if (isTab(param)) return param;
  if (welcome) return "connections";
  // #mục được xử lý sau khi gắn trang (effect bên dưới) để HTML máy chủ và trình duyệt khớp nhau
  return "account";
}

function SettingsBody() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const dirtyMap = useDirtyMap();
  const { items: data, update, checking, setChecking, refresh } = useConnections();
  const [error, setError] = useState<ApiError>();
  const autoChecked = useRef(false);
  const onboarding = useApi(api.onboarding);
  const [tab, setTab] = useState<SettingsTab>(() => initialTab(params.get("tab"), !!params.get("welcome")));

  const goTo = useCallback(
    (next: SettingsTab, anchor?: string) => {
      setTab(next);
      router.replace(`${pathname}?tab=${next}${anchor ? `#${anchor}` : ""}`, { scroll: false });
      requestAnimationFrame(() => {
        const el = anchor ? document.getElementById(anchor) : null;
        if (el) {
          el.scrollIntoView?.({ behavior: "smooth", block: "start" });
          el.querySelector<HTMLElement>("input, select, textarea")?.focus({ preventScroll: true });
        }
      });
    },
    [router, pathname],
  );
  const pickSection = useCallback(
    (id: string) => {
      const s = resolveSection(id);
      if (s) goTo(s.tab, s.id);
    },
    [goTo],
  );

  // Link có #mục (kể cả link cũ /settings#facebook): mở đúng tab rồi cuộn tới mục
  useEffect(() => {
    const onHash = () => {
      const s = resolveSection(window.location.hash);
      if (!s) return;
      setTab(s.tab);
      requestAnimationFrame(() => document.getElementById(s.id)?.scrollIntoView?.({ block: "start" }));
    };
    onHash();
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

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

  const reloadOnboarding = onboarding.reload;
  const card = (provider: string) => {
    if (error && !data) return <LoadError error={error} onRetry={() => (setError(undefined), void refresh())} />;
    const it = data?.find((i) => i.provider === provider);
    if (!it) return <PageSkeleton cards={1} />;
    return (
      <IntegrationCard
        integration={it}
        checking={!!checking[it.provider]}
        onChange={(x) => {
          update(x);
          void reloadOnboarding();
        }}
        onChecking={(v) => setChecking(it.provider, v)}
      />
    );
  };

  const dirtyTabs = new Set(
    Object.entries(dirtyMap)
      .filter(([, v]) => v)
      .map(([k]) => DIRTY_TAB[k]),
  );
  const panel = (t: SettingsTab) => ({
    role: "tabpanel",
    id: `panel-${t}`,
    "aria-labelledby": `tab-${t}`,
    hidden: tab !== t,
    className: "space-y-6",
  });

  return (
    <div className="space-y-6">
      {params.get("welcome") && <Notice kind="success">Tạo tài khoản thành công! Bước tiếp theo: gắn Fanpage (bắt buộc để tự đăng) và Shopee Affiliate bên dưới.</Notice>}
      <Readiness data={onboarding.data} onPick={pickSection} />

      <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
        <aside className="min-w-0 space-y-3 lg:sticky lg:top-[88px] lg:self-start">
          <SettingsSearch onPick={pickSection} />
          <div role="tablist" aria-label="Nhóm cài đặt" aria-orientation="vertical" data-allow-hscroll className="flex gap-1 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible">
            {TABS.map((t) => (
              <button
                key={t.key}
                type="button"
                role="tab"
                id={`tab-${t.key}`}
                aria-selected={tab === t.key}
                aria-controls={`panel-${t.key}`}
                onClick={() => goTo(t.key)}
                className={`flex shrink-0 items-center justify-between gap-2 rounded-2xl px-4 py-2.5 text-left text-sm transition lg:w-full ${
                  tab === t.key ? "bg-primary font-semibold text-on-accent" : "text-muted hover:bg-surface hover:text-text"
                }`}
              >
                <span>
                  {t.label}
                  <span className={`hidden text-xs font-normal lg:block ${tab === t.key ? "text-on-accent/90" : "text-muted"}`}>{t.hint}</span>
                </span>
                {dirtyTabs.has(t.key) && (
                  <span className="size-2 shrink-0 rounded-full bg-amber" title="Có thay đổi chưa lưu">
                    <span className="sr-only">có thay đổi chưa lưu</span>
                  </span>
                )}
              </button>
            ))}
          </div>
        </aside>

        <div className="min-w-0">
          <div {...panel("account")}>
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
              <Section id="profile">
                <ProfileCard />
              </Section>
              <Section id="password">
                <PasswordCard />
              </Section>
            </div>
          </div>

          <div {...panel("brand")}>
            <Section id="channel">
              <ChannelProfileCard />
            </Section>
            <Section id="brand-dna">
              <BrandDnaCard />
            </Section>
            <Section id="brand-kit">
              <BrandKitCard />
            </Section>
          </div>

          <div {...panel("connections")}>
            <div className="flex flex-wrap items-center gap-4 text-sm" aria-label="Tóm tắt kết nối">
              <ConnSummary provider="facebook" />
              <ConnSummary provider="shopee" />
            </div>
            <Section id="facebook">{card("facebook")}</Section>
            <Section id="shopee">{card("shopee")}</Section>
            <Section id="ai-provider">
              <AiProviderCard version={data?.map((d) => `${d.provider}${d.connected}`).join() ?? ""} />
            </Section>
            <Section id="ai-cost">
              <AiCostCard />
            </Section>
            <Section id="claude-desktop">
              <McpCard />
            </Section>
            <Section id="gemini">
              <p className="mb-3 text-sm text-muted">Không bắt buộc, có gói miễn phí: dán khoá từ Google AI Studio để AI tự lên ý tưởng và tự động tạo video.</p>
              {card("gemini")}
            </Section>
            <Section id="anthropic">
              <p className="mb-3 text-sm text-muted">
                Không bắt buộc: có khoá Claude thì Vẹt lên ý tưởng, viết kịch bản, chia cảnh bằng AI. Phí tính theo token trên tài khoản Anthropic của bạn.
              </p>
              {card("anthropic")}
            </Section>
            <Section id="youtube">
              <p className="mb-3 text-sm text-muted">Không bắt buộc: thêm khoá để trang Xu hướng lấy video YouTube đang hot ở Việt Nam (API chính thức, miễn phí trong hạn mức).</p>
              {card("youtube")}
            </Section>
          </div>

          <div {...panel("publishing")}>
            <Section id="queue">
              <PublishingCard />
            </Section>
            <Section id="rules">
              <Card title="Quy tắc cứng" subtitle="Hệ thống luôn áp dụng, không tắt được.">
                <ul className="list-disc space-y-2 pl-5 text-sm">
                  {RULES.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              </Card>
            </Section>
          </div>

          <div {...panel("video")}>
            <p className="text-sm text-muted">
              Kho cảnh nền (không bắt buộc): video/ảnh miễn phí làm nền mờ phía sau mẫu cảnh, tự ghi tên tác giả. Chỉ cần một trong hai. Giọng đọc mặc định và độ dài video nằm ở{" "}
              <button type="button" className="text-primary hover:underline" onClick={() => goTo("brand", "channel")}>
                Hồ sơ kênh
              </button>
              .
            </p>
            <p role="note" className="rounded-2xl bg-primary/10 px-4 py-3 text-sm">
              <b>Cảnh nền được chọn ở đâu?</b> Ở trang Phân cảnh của từng video: nút <b>Chọn cảnh nền</b> trên mỗi cảnh, hoặc{" "}
              <b>Tự chọn cảnh nền cho tất cả cảnh</b>. Khi dùng <b>Tự động tạo video</b> (hoặc hàng loạt), cảnh nền được chọn tự động nếu để
              “Tự chọn cảnh nền” khác Tắt. Cảnh ảnh sản phẩm luôn giữ ảnh thật, không đặt nền.
            </p>
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
              <Section id="pexels">{card("pexels")}</Section>
              <Section id="pixabay">{card("pixabay")}</Section>
            </div>
          </div>

          <div {...panel("data")}>
            <Section id="storage">
              <StorageCard />
            </Section>
          </div>
        </div>
      </div>
    </div>
  );
}

export function SettingsView() {
  return (
    <DirtyProvider>
      <SettingsBody />
    </DirtyProvider>
  );
}
