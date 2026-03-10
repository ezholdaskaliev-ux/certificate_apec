import { NextRequest, NextResponse } from "next/server";
import { verifyToken } from "@/lib/auth";

/**
 * Middleware для защиты маршрутов /admin/dashboard.
 * Если пользователь не авторизован — редирект на /admin (страницу входа).
 */
export async function proxy(request: NextRequest) {
	const { pathname } = request.nextUrl;

	// Защищаем только dashboard (не страницу логина)
	if (pathname.startsWith("/admin/dashboard")) {
		const token = request.cookies.get("admin_session")?.value;

		if (!token) {
			return NextResponse.redirect(new URL("/admin", request.url));
		}

		const payload = await verifyToken(token);
		if (!payload) {
			const response = NextResponse.redirect(new URL("/admin", request.url));
			// Чистим невалидную куку
			response.cookies.set("admin_session", "", { maxAge: 0 });
			return response;
		}
	}

	return NextResponse.next();
}

export const config = {
	matcher: ["/admin/dashboard", "/admin/dashboard/:path*"],
};
