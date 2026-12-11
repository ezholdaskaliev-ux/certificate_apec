/** Общие правила для логинов и паролей (используются и в API, и в скрипте). */

export const MIN_PASSWORD_LENGTH = 10;

/** Возвращает текст ошибки или null, если пароль подходит. */
export function checkPassword(password: unknown): string | null {
	if (typeof password !== "string" || password.length < MIN_PASSWORD_LENGTH) {
		return `Пароль должен быть не короче ${MIN_PASSWORD_LENGTH} символов.`;
	}
	if (password.length > 200) return "Пароль слишком длинный (максимум 200 символов).";
	const groups = [/[a-zа-яё]/, /[A-ZА-ЯЁ]/, /\d/, /[^\p{L}\d]/u].filter((r) => r.test(password)).length;
	if (groups < 3) {
		return "Пароль должен содержать минимум 3 из 4 групп: строчные буквы, заглавные, цифры, символы.";
	}
	return null;
}

/** Логин: 3–50 символов — буквы, цифры и . _ - @ + */
export function normalizeUsername(value: unknown): string | null {
	if (typeof value !== "string") return null;
	const username = value.trim().toLowerCase();
	return /^[\p{L}\p{N}._@+-]{3,50}$/u.test(username) ? username : null;
}

export const USERNAME_RULES = "Логин: от 3 до 50 символов — буквы, цифры и знаки . _ - @ +";
