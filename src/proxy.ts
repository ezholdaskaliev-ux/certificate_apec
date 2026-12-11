import { NextRequest, NextResponse } from "next/server";
import { verifyToken, clearSessionCookie, COOKIE_NAME } from "@/lib/auth";

/**
 * Страницы админки живут по адресу /dolly.
 * - Без валидной сессии внутренние страницы перенаправляют на вход (/dolly).
 * - С валидной сессией страница входа сразу открывает реестр.
 * Это только удобство интерфейса: настоящая проверка прав (с базой) выполняется
 * в каждом API-роуте через requireAdmin().
 */
export async function proxy(request: NextRequest) {
	const token = request.cookies.get(COOKIE_NAME)?.value;
	const payload = token ? await verifyToken(token) : null;
	const isLoginPage = request.nextUrl.pathname === "/dolly";

	if (isLoginPage) {
		return payload ? NextResponse.redirect(new URL("/dolly/dashboard", request.url)) : NextResponse.next();
	}

	if (!payload) {
		const response = NextResponse.redirect(new URL("/dolly", request.url));
		if (token) clearSessionCookie(response);
		return response;
	}

	return NextResponse.next();
}

export const config = {
	matcher: ["/dolly", "/dolly/dashboard/:path*", "/dolly/account/:path*", "/dolly/users/:path*", "/dolly/log/:path*"],
};
