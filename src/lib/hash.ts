import { createHash, createHmac } from "crypto";

/**
 * Хэширование ИИН.
 *
 * ИИН имеет жёсткую структуру (дата рождения + век/пол + номер + контрольная цифра),
 * поэтому реальных вариантов всего ~10^8 — обычный SHA-256 перебирается за секунды.
 * Используем HMAC-SHA256 с секретным «перцем» IIN_PEPPER, который хранится только
 * в переменных окружения (Vercel / .env.local), а не в базе. Без него утёкшая база
 * не позволит восстановить ИИН.
 *
 * ВАЖНО: если сменить или потерять IIN_PEPPER, все существующие записи перестанут
 * находиться. Храните значение в надёжном месте.
 */

function getPepper(): string {
	const pepper = process.env.IIN_PEPPER;
	if (!pepper || pepper.length < 32) {
		throw new Error(
			"IIN_PEPPER не задан или короче 32 символов. Добавьте его в .env.local и в Vercel → Settings → Environment Variables."
		);
	}
	return pepper;
}

/** Основной (новый) хэш ИИН — HMAC-SHA256 с секретом. */
export function hashIIN(iin: string): string {
	return createHmac("sha256", getPepper()).update(iin.trim()).digest("hex");
}

/**
 * Старый хэш (обычный SHA-256), которым были записаны ранние записи.
 * Используется только для поиска и автоматического перевода старых записей
 * на новый хэш. Новые записи им не создаются.
 */
export function legacyHashIIN(iin: string): string {
	return createHash("sha256").update(iin.trim()).digest("hex");
}
