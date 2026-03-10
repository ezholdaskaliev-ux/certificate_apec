import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
	throw new Error("JWT_SECRET не задан в .env.local");
}

// Кодируем секрет в Uint8Array для jose
const secretBytes = new TextEncoder().encode(JWT_SECRET);

const COOKIE_NAME = "admin_session";
const TOKEN_EXPIRES = "8h"; // Сессия живёт 8 часов

export interface AdminPayload {
	adminId: string;
	username: string;
}

/** Создаёт подписанный JWT токен */
export async function signToken(payload: AdminPayload): Promise<string> {
	return await new SignJWT({ ...payload })
		.setProtectedHeader({ alg: "HS256" })
		.setIssuedAt()
		.setExpirationTime(TOKEN_EXPIRES)
		.sign(secretBytes);
}

/** Верифицирует JWT токен, возвращает payload или null */
export async function verifyToken(
	token: string
): Promise<AdminPayload | null> {
	try {
		const { payload } = await jwtVerify(token, secretBytes);
		return payload as unknown as AdminPayload;
	} catch {
		return null;
	}
}

/** Устанавливает httpOnly сессионную куку */
export function setSessionCookie(response: NextResponse, token: string): void {
	response.cookies.set(COOKIE_NAME, token, {
		httpOnly: true,      // Недоступна из JS браузера
		secure: process.env.NODE_ENV === "production", // HTTPS only в проде
		sameSite: "strict",  // Защита от CSRF
		maxAge: 60 * 60 * 8, // 8 часов в секундах
		path: "/",
	});
}

/** Удаляет сессионную куку */
export function clearSessionCookie(response: NextResponse): void {
	response.cookies.set(COOKIE_NAME, "", {
		httpOnly: true,
		secure: process.env.NODE_ENV === "production",
		sameSite: "strict",
		maxAge: 0,
		path: "/",
	});
}

/** Проверяет сессию из входящего запроса */
export async function getAdminSession(
	request: NextRequest
): Promise<AdminPayload | null> {
	const token = request.cookies.get(COOKIE_NAME)?.value;
	if (!token) return null;
	return await verifyToken(token);
}

/** Проверяет сессию на серверных страницах (для Server Components) */
export async function getAdminSessionFromCookies(): Promise<AdminPayload | null> {
	const cookieStore = await cookies();
	const token = cookieStore.get(COOKIE_NAME)?.value;
	if (!token) return null;
	return await verifyToken(token);
}
