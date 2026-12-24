"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";

import { Notice } from "@/components/ui/Feedback";
import { SubmitButton, TextField } from "@/components/ui/Form";
import { api } from "@/lib/api";

/** Chỉ cho chuyển hướng nội bộ (tránh open redirect qua ?next=). */
export function safeNext(next: string | null): string {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
}

export function validatePassword(pw: string): string | null {
  if (pw.length < 8) return "Mật khẩu cần ít nhất 8 ký tự";
  if (!/[a-zA-Z]/.test(pw) || !/\d/.test(pw)) return "Mật khẩu cần có cả chữ và số";
  return null;
}

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      await api.login(String(form.get("email")), String(form.get("password")));
      router.replace(safeNext(params.get("next")));
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Đăng nhập</h1>
        <p className="mt-1 text-sm text-muted">Đăng nhập để quản lý video và lịch đăng Fanpage.</p>
      </div>
      {error ? (
        <Notice kind="error">{error}</Notice>
      ) : (
        params.has("expired") && <Notice kind="error">Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.</Notice>
      )}
      <TextField label="Email" name="email" type="email" autoComplete="email" required placeholder="ban@vidu.com" />
      <TextField label="Mật khẩu" name="password" type="password" autoComplete="current-password" required />
      <SubmitButton busy={busy}>{busy ? "Đang đăng nhập..." : "Đăng nhập"}</SubmitButton>
      <p className="text-sm text-muted">
        Chưa có tài khoản?{" "}
        <Link href="/register" className="font-semibold text-primary hover:underline">
          Đăng ký
        </Link>
      </p>
    </form>
  );
}

export function RegisterForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const name = String(form.get("name")).trim();
    const email = String(form.get("email")).trim();
    const password = String(form.get("password"));
    if (!name) return setError("Vui lòng nhập tên hiển thị");
    const pwError = validatePassword(password);
    if (pwError) return setError(pwError);
    if (password !== form.get("confirm")) return setError("Mật khẩu nhập lại không khớp");

    setBusy(true);
    setError(null);
    try {
      await api.register(email, name, password);
      router.replace("/settings?welcome=1");
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      <div>
        <h1 className="text-2xl font-semibold">Tạo tài khoản</h1>
        <p className="mt-1 text-sm text-muted">Sau khi đăng ký, bạn gắn Fanpage và Shopee trong Cài đặt.</p>
      </div>
      {error && <Notice kind="error">{error}</Notice>}
      <TextField label="Tên hiển thị" name="name" autoComplete="name" required placeholder="Fanpage Review Nhanh" />
      <TextField label="Email" name="email" type="email" autoComplete="email" required placeholder="ban@vidu.com" />
      <TextField
        label="Mật khẩu"
        name="password"
        type="password"
        autoComplete="new-password"
        required
        hint="Ít nhất 8 ký tự, gồm cả chữ và số."
      />
      <TextField label="Nhập lại mật khẩu" name="confirm" type="password" autoComplete="new-password" required />
      <SubmitButton busy={busy}>{busy ? "Đang tạo tài khoản..." : "Đăng ký"}</SubmitButton>
      <p className="text-sm text-muted">
        Đã có tài khoản?{" "}
        <Link href="/login" className="font-semibold text-primary hover:underline">
          Đăng nhập
        </Link>
      </p>
    </form>
  );
}
