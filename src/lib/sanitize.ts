/**
 * Утилиты валидации и санитизации входных данных.
 * ИИН в Казахстане — 12 цифр.
 */

/** Проверяет что ИИН состоит ровно из 12 цифр */
export function validateIIN(iin: string): boolean {
	if (typeof iin !== "string") return false;
	return /^\d{12}$/.test(iin.trim());
}

/** Очищает ИИН — только цифры */
export function sanitizeIIN(iin: string): string {
	return iin.replace(/\D/g, "").slice(0, 12);
}

/** Проверяет что строка не пустая и не длиннее максимума */
export function validateString(
	value: unknown,
	maxLength = 200
): value is string {
	return (
		typeof value === "string" &&
		value.trim().length > 0 &&
		value.length <= maxLength
	);
}

/** Маскирует ИИН для отображения в UI — показывает только последние 4 цифры */
export function maskIIN(iin: string): string {
	if (iin.length !== 12) return "****";
	return `****-****-${iin.slice(8)}`;
}
