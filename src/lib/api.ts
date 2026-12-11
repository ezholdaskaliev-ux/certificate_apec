import { NextRequest, NextResponse } from "next/server";

/** Ответ с ошибкой в едином формате */
export function jsonError(message: string, status: number) {
	return NextResponse.json({ error: message }, { status });
}

/** Максимальный размер JSON-тела запроса (байт). Нашим формам хватает с запасом. */
const MAX_BODY_BYTES = 32 * 1024;

/** Читает JSON-объект из тела запроса или возвращает null (в том числе если тело слишком большое) */
export async function readJsonObject(request: NextRequest): Promise<Record<string, unknown> | null> {
	try {
		const declared = Number(request.headers.get("content-length") ?? 0);
		if (declared > MAX_BODY_BYTES) return null;
		const text = await request.text();
		if (text.length > MAX_BODY_BYTES) return null;
		const body = JSON.parse(text);
		return body && typeof body === "object" && !Array.isArray(body) ? body : null;
	} catch {
		return null;
	}
}

/** Логирует ошибку и отдаёт 500 без подробностей */
export function serverError(scope: string, error: unknown) {
	console.error(`[${scope}] error:`, error);
	return jsonError("Внутренняя ошибка сервера.", 500);
}

/** Ошибка уникального индекса MongoDB */
export function isDuplicateKey(error: unknown): boolean {
	return (error as { code?: number })?.code === 11000;
}
