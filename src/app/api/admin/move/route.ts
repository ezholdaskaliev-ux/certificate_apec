import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import Certificate from "@/models/Certificate";
import { checkTargetFolder, countInaccessible } from "@/lib/access";
import { requireAdmin } from "@/lib/auth";
import { isRateLimited, RATE_LIMITS } from "@/lib/rateLimit";
import { isObjectId } from "@/lib/sanitize";
import { jsonError, readJsonObject, serverError } from "@/lib/api";
import { audit } from "@/lib/audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_IDS = 500;

/**
 * Переместить сертификаты в папку или в общую папку (folderId: null).
 * Сотрудник может перемещать только свои сертификаты и только в свои папки;
 * суперадмин — любые и куда угодно.
 * Тело: { ids: string[], folderId: string | null }
 */
export async function POST(request: NextRequest) {
	const auth = await requireAdmin(request);
	if ("response" in auth) return auth.response;

	const body = await readJsonObject(request);
	const ids = body?.ids;
	const folderId = body?.folderId ?? null;

	if (!Array.isArray(ids) || ids.length === 0 || ids.length > MAX_IDS || !ids.every(isObjectId)) {
		return jsonError(`Выберите от 1 до ${MAX_IDS} сертификатов.`, 400);
	}
	if (folderId !== null && !isObjectId(folderId)) {
		return jsonError("Неверная папка.", 400);
	}

	try {
		if (await isRateLimited(request, RATE_LIMITS.ADMIN_WRITE, auth.session.adminId)) {
			return jsonError("Слишком много запросов. Подождите минуту.", 429);
		}
		await connectDB();

		const uniqueIds = [...new Set(ids as string[])];
		const target = await checkTargetFolder(auth.session, folderId);
		if ("error" in target) return jsonError(target.error, target.status);
		if ((await countInaccessible(auth.session, uniqueIds)) > 0) {
			return jsonError("Часть сертификатов недоступна. Обновите страницу.", 403);
		}

		const result = await Certificate.updateMany(
			{ _id: { $in: uniqueIds } },
			{ $set: { folderId } }
		);
		await audit(request, auth.session, "cert.move", `${result.modifiedCount} шт. → ${target.name ? `«${target.name}»` : "общая папка"}`);
		return NextResponse.json({ success: true, moved: result.modifiedCount, folderId });
	} catch (error) {
		return serverError("admin/move", error);
	}
}
