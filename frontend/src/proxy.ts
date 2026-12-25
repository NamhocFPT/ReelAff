import { NextResponse, type NextRequest } from "next/server";

/** Tên cookie phiên — trùng backend (reelaff/api/deps.py). */
export const SESSION_COOKIE = "reelaff_session";
const AUTH_PAGES = ["/login", "/register"];

/**
 * Chặn trang khi chưa đăng nhập (chỉ kiểm tra có cookie; backend mới là nơi xác thực thật —
 * phiên hết hạn sẽ nhận 401 và giao diện tự chuyển về /login).
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const loggedIn = request.cookies.has(SESSION_COOKIE);
  const isAuthPage = AUTH_PAGES.includes(pathname);

  if (!loggedIn && !isAuthPage) {
    const url = new URL("/login", request.url);
    if (pathname !== "/") url.searchParams.set("next", pathname + search);
    return NextResponse.redirect(url);
  }
  // `expired=1`: giao diện vừa nhận 401 (phiên cũ) — luôn cho vào /login, tránh vòng lặp chuyển hướng.
  if (loggedIn && isAuthPage && !request.nextUrl.searchParams.has("expired")) {
    return NextResponse.redirect(new URL("/", request.url));
  }
  return NextResponse.next();
}

export const config = {
  // Bỏ qua API, file tĩnh, ảnh tối ưu, favicon và manifest (logo cần tải được trước khi đăng nhập).
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|manifest.webmanifest|.*\\.(?:png|jpg|svg|ico)$).*)"],
};
