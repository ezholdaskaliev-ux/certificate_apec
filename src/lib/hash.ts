import { createHash } from "crypto";

/**
 * Хэширует ИИН с помощью SHA-256.
 * ИИН никогда не хранится в открытом виде в БД.
 * Используем детерминированный хэш чтобы всегда находить одну запись.
 */
export function hashIIN(iin: string): string {
	return createHash("sha256")
		.update(iin.trim())
		.digest("hex");
}
