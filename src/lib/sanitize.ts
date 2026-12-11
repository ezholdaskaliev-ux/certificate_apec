/**
 * Утилиты валидации и санитизации входных данных.
 * ИИН в Казахстане — 12 цифр.
 */

/** Проверяет что ИИН состоит ровно из 12 цифр */
export function validateIIN(iin: string): boolean {
	return typeof iin === "string" && /^\d{12}$/.test(iin);
}

/** Очищает ИИН — только цифры. Для не-строк возвращает пустую строку. */
export function sanitizeIIN(iin: unknown): string {
	if (typeof iin !== "string") return "";
	return iin.replace(/\D/g, "").slice(0, 12);
}

/** Проверяет что строка не пустая и не длиннее максимума */
export function validateString(value: unknown, maxLength = 200): value is string {
	return typeof value === "string" && value.trim().length > 0 && value.length <= maxLength;
}

/** Схлопывает пробелы и обрезает края. Для не-строк возвращает пустую строку. */
export function cleanText(value: unknown): string {
	if (typeof value !== "string") return "";
	return value.replace(/\s+/g, " ").trim();
}

/** ФИО: 2–300 символов, только буквы, пробелы, дефис, апостроф и точка */
export function validateFullName(name: string): boolean {
	return name.length >= 2 && name.length <= 300 && /^[\p{L}\s.'’-]+$/u.test(name);
}

/** Номер сертификата: 1–100 символов, буквы, цифры и - / . _ № # пробел */
export function validateCertNumber(num: string): boolean {
	return num.length >= 1 && num.length <= 100 && /^[\p{L}\p{N}\s\-/._№#]+$/u.test(num);
}

/**
 * Дата выдачи в формате YYYY-MM-DD: реальная дата не раньше 1990 года
 * и не позже завтрашнего дня. Возвращает Date (UTC) или null.
 */
export function parseIssueDate(value: unknown): Date | null {
	if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
	const date = new Date(`${value}T00:00:00.000Z`);
	if (Number.isNaN(date.getTime())) return null;
	// Отсекаем «2026-02-31» и подобные: Date молча переносит их на следующий месяц
	if (date.toISOString().slice(0, 10) !== value) return null;
	const min = Date.UTC(1990, 0, 1);
	const max = Date.now() + 24 * 60 * 60 * 1000;
	if (date.getTime() < min || date.getTime() > max) return null;
	return date;
}

/** Маскирует ИИН для отображения в UI — показывает только последние 4 цифры */
export function maskIIN(iin: string): string {
	if (iin.length !== 12) return "****";
	return `****-****-${iin.slice(8)}`;
}


/** Проверяет строку на формат MongoDB ObjectId */
export function isObjectId(value: unknown): value is string {
	return typeof value === "string" && /^[a-f0-9]{24}$/.test(value);
}

/** Название папки: 1–80 символов после очистки пробелов */
export function cleanFolderName(value: unknown): string | null {
	const name = cleanText(value);
	return name.length >= 1 && name.length <= 80 ? name : null;
}
