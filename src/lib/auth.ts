import { SignJWT, jwtVerify } from "jose";
import { NextRequest, NextResponse } from "next/server";

/**
 * Имя сессионной куки. В проде используем префикс __Host-: браузер примет такую куку
 * только по HTTPS, без Domain и с Path=/ — её нельзя подменить с поддомена.
 */
export const COOKIE_NAME = process.env.NODE_ENV === "production" ? "__Host-dsid" : "dsid";
const TOKEN_TTL_SEC = 60 * 60 * 8; // Сессия живёт 8 часов

function getSecret(): Uint8Array {
	const secret = process.env.JWT_SECRET;
	if (!secret || secret.length < 32) {
		throw new Error("JWT_SECRET не задан или короче 32 символов (.env.local / Vercel).");
	}
	return new TextEncoder().encode(secret);
}

export interface AdminPayload {
	adminId: string;
	username: string;
	/** Время выдачи токена (секунды) */
	iat: number;
}

/** Создаёт подписанный JWT токен */
export async function signToken(payload: { adminId: string; username: string }): Promise<string> {
	return await new SignJWT({ ...payload })
		.setProtectedHeader({ alg: "HS256" })
		.setIssuedAt()
		.setExpirationTime(`${TOKEN_TTL_SEC}s`)
		.sign(getSecret());
}

/** Проверяет подпись и срок JWT. Возвращает payload или null. */
export async function verifyToken(token: string): Promise<AdminPayload | null> {
	try {
		const { payload } = await jwtVerify(token, getSecret(), { algorithms: ["HS256"] });
		if (
			typeof payload.adminId !== "string" ||
			typeof payload.username !== "string" ||
			typeof payload.iat !== "number"
		) {
			return null;
		}
		return { adminId: payload.adminId, username: payload.username, iat: payload.iat };
	} catch {
		return null;
	}
}

const cookieBase = {
	httpOnly: true, // Недоступна из JS браузера
	secure: process.env.NODE_ENV === "production", // Только HTTPS в проде
	sameSite: "strict" as const, // Защита от CSRF
	path: "/",
};

/** Устанавливает httpOnly сессионную куку */
export function setSessionCookie(response: NextResponse, token: string): void {
	response.cookies.set(COOKIE_NAME, token, { ...cookieBase, maxAge: TOKEN_TTL_SEC });
}

/** Удаляет сессионную куку */
export function clearSessionCookie(response: NextResponse): void {
	response.cookies.set(COOKIE_NAME, "", { ...cookieBase, maxAge: 0 });
}

/**
 * Для изменяющих запросов: если браузер прислал Origin, он должен совпадать с сайтом.
 * Дополнительная защита от CSRF к sameSite=strict.
 */
function isSameOrigin(request: NextRequest): boolean {
	const origin = request.headers.get("origin");
	if (!origin) return true;
	const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
	try {
		return new URL(origin).host === host;
	} catch {
		return false;
	}
}

export interface AdminSession {
	adminId: string;
	username: string;
	role: "superadmin" | "admin";
	iat: number;
}

type AuthResult = { session: AdminSession } | { response: NextResponse };

/**
 * Полная проверка администратора для API-роутов:
 * подпись токена, совпадение Origin, наличие админа в базе и то,
 * что токен выдан после последней смены пароля.
 * Логин и роль берутся из базы, поэтому изменения действуют сразу.
 * Возвращает либо сессию, либо готовый ответ с ошибкой.
 */
export async function requireAdmin(request: NextRequest): Promise<AuthResult> {
	if (request.method !== "GET" && !isSameOrigin(request)) {
		return { response: NextResponse.json({ error: "Запрос отклонён." }, { status: 403 }) };
	}

	const token = request.cookies.get(COOKIE_NAME)?.value;
	const payload = token ? await verifyToken(token) : null;
	if (!payload || !/^[a-f0-9]{24}$/.test(payload.adminId)) {
		return { response: NextResponse.json({ error: "Не авторизован." }, { status: 401 }) };
	}

	// Импортируем модель лениво, чтобы proxy.ts (который тоже использует этот файл) не тянул mongoose
	const [{ connectDB }, { default: Admin }] = await Promise.all([
		import("@/lib/mongodb"),
		import("@/models/Admin"),
	]);
	await connectDB();
	const admin = await Admin.findById(payload.adminId)
		.select("username role passwordChangedAt")
		.lean<{ username: string; role?: string; passwordChangedAt?: Date } | null>();

	const changedAtSec = admin?.passwordChangedAt
		? Math.floor(admin.passwordChangedAt.getTime() / 1000)
		: 0;

	if (!admin || payload.iat < changedAtSec) {
		const response = NextResponse.json({ error: "Сессия истекла. Войдите снова." }, { status: 401 });
		clearSessionCookie(response);
		return { response };
	}

	return {
		session: {
			adminId: payload.adminId,
			username: admin.username,
			role: admin.role === "superadmin" ? "superadmin" : "admin",
			iat: payload.iat,
		},
	};
}

/** То же, что requireAdmin, но только для суперадминистратора. */
export async function requireSuperAdmin(request: NextRequest): Promise<AuthResult> {
	const auth = await requireAdmin(request);
	if ("session" in auth && auth.session.role !== "superadmin") {
		return {
			response: NextResponse.json({ error: "Доступно только суперадминистратору." }, { status: 403 }),
		};
	}
	return auth;
}
