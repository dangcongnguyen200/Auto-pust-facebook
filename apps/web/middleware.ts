import { NextRequest, NextResponse } from "next/server";

// Middleware chạy trên server — không thể đọc localStorage.
// Dùng cookie refreshToken (do API set httpOnly khi login/register) để bảo vệ route.
export function middleware(request: NextRequest) {
  const path = request.nextUrl.pathname;
  // Bỏ qua API proxy requests — không redirect /api/* về /login
  if (path.startsWith("/api/")) return NextResponse.next();
  const hasSession = request.cookies.has("refreshToken");
  const isAuthRoute = path.startsWith("/login") || path.startsWith("/register");
  // Tất cả route khác trong app đều cần đăng nhập (trừ static/assets)
  const isProtected = !isAuthRoute && path !== "/favicon.ico";

  // Chưa login mà vào route được bảo vệ → đá về /login
  if (isProtected && !hasSession) {
    const url = new URL("/login", request.url);
    url.searchParams.set("next", path);
    return NextResponse.redirect(url);
  }

  // Đã login mà vào login/register → về dashboard
  if (isAuthRoute && hasSession) {
    return NextResponse.redirect(new URL("/", request.url));
  }

  return NextResponse.next();
}

export const config = {
  // Áp dụng cho mọi page trừ _next static, static files
  matcher: ["/((?!_next/static|_next/image|favicon.ico|images|.*\\.\\w+$).*)"],
};
