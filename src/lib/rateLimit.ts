import { NextRequest } from "next/server";

interface RateLimitEntry {
	count: number;
	resetAt: number;
}

// In-memory хранилище (сбрасывается при перезапуске сервера)
const store = new Map<string, RateLimitEntry>();

// Очистка устаревших записей каждые 5 минут
setInterval(() => {
	const now = Date.now();
	for (const [key, entry] of store.entries()) {
		if (now > entry.resetAt) store.delete(key);
	}
}, 5 * 60 * 1000);

export interface RateLimitConfig {
	/** Максимальное количество запросов за период */
	max: number;
	/** Период в секундах */
	windowSec: number;
}

/**
 * Проверяет rate limit для IP-адреса.
 * Возвращает true если лимит превышен.
 */
export function isRateLimited(
	request: NextRequest,
	config: RateLimitConfig
): boolean {
	const ip =
		request.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
		request.headers.get("x-real-ip") ||
		"unknown";

	const key = `${request.nextUrl.pathname}:${ip}`;
	const now = Date.now();

	let entry = store.get(key);

	if (!entry || now > entry.resetAt) {
		// Первый запрос или окно сброшено
		store.set(key, {
			count: 1,
			resetAt: now + config.windowSec * 1000,
		});
		return false;
	}

	entry.count++;
	if (entry.count > config.max) return true;

	return false;
}

/** Конфигурации лимитов для разных роутов */
export const RATE_LIMITS = {
	LOOKUP: { max: 10, windowSec: 60 },      // 10 запросов / минута для поиска
	ADMIN_LOGIN: { max: 5, windowSec: 300 },  // 5 попыток / 5 минут для логина
	UPLOAD: { max: 30, windowSec: 60 },       // 30 загрузок / минута
} as const;
