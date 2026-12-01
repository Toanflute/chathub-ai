import { NextResponse } from "next/server";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const configuredEmail = process.env.CHATHUB_AUTH_EMAIL?.trim().toLowerCase();
    const configuredPassword = process.env.CHATHUB_AUTH_PASSWORD;

    if (!configuredEmail || !configuredPassword) {
      return NextResponse.json({ error: "Tài khoản quản trị chưa được cấu hình." }, { status: 503 });
    }
    if (email !== configuredEmail || password !== configuredPassword) {
      return NextResponse.json({ error: "Email hoặc mật khẩu không chính xác." }, { status: 401 });
    }

    const response = NextResponse.json({ success: true });
    response.cookies.set("chathub-auth", "true", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return response;
  } catch {
    return NextResponse.json({ error: "Yêu cầu đăng nhập không hợp lệ." }, { status: 400 });
  }
}
