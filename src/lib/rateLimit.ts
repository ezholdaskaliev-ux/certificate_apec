import { createHash } from "crypto";
import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import RateLimit from "@/models/RateLimit";

export interface RateLimitConfig {
	/** Имя лимита (часть ключа) */
	name: string;
	/** Максимальное количество запросов за окно */
	max: number;
	/** Длина окна в секундах */
	windowSec: number;
}

/** Конфигурации лимитов для разных роутов */
export const RATE_LIMITS = {
	LOOKUP: { name: "lookup", max: 10, windowSec: 60 },              // 10 / минута
	LOOKUP_DAY: { name: "lookup-day", max: 100, windowSec: 86400 },   // 100 / сутки
	ADMIN_LOGIN: { name: "login", max: 5, windowSec: 300 },           // 5 / 5 минут с одного IP
	ADMIN_LOGIN_USER: { name: "login-user", max: 10, windowSec: 900 }, // 10 / 15 минут на один логин
	ADMIN_LOGIN_DAY: { name: "login-day", max: 30, windowSec: 86400 },  // 30 / сутки с одного IP
	ADMIN_WRITE: { name: "admin-write", max: 60, windowSec: 60 },     // 60 изменений / минута
	PASSWORD_CHECK: { name: "password-check", max: 10, windowSec: 900 }, // 10 проверок текущего пароля / 15 минут
} as const satisfies Record<string, RateLimitConfig>;

/**
 * IP клиента. На Vercel заголовки x-real-ip / x-forwarded-for выставляет сам Vercel
 * и перезаписывает значения от клиента, поэтому подделать их нельзя.
 */
export function getClientIp(request: NextRequest): string {
	return (
		request.headers.get("x-real-ip")?.trim() ||
		request.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
		"unknown"
	);
}

function hashKey(value: string): string {
	// Не храним IP и логины в открытом виде
	return createHash("sha256").update(value).digest("hex").slice(0, 32);
}

/**
 * Увеличивает счётчик и возвращает true, если лимит превышен.
 * subject — по чему считаем (по умолчанию IP клиента).
 */
export async function isRateLimited(
	request: NextRequest,
	config: RateLimitConfig,
	subject?: string
): Promise<boolean> {
	const windowMs = config.windowSec * 1000;
	const windowStart = Math.floor(Date.now() / windowMs) * windowMs;
	const key = `${config.name}:${hashKey(subject ?? getClientIp(request))}:${windowStart}`;

	await connectDB();

	const increment = () =>
		RateLimit.findOneAndUpdate(
			{ key },
			{ $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date(windowStart + windowMs) } },
			{ upsert: true, returnDocument: "after", lean: true }
		);

	let doc;
	try {
		doc = await increment();
	} catch (error) {
		// Два одновременных upsert могут столкнуться на уникальном индексе — повторяем
		if ((error as { code?: number }).code === 11000) doc = await increment();
		else throw error;
	}

	return (doc?.count ?? 0) > config.max;
}
