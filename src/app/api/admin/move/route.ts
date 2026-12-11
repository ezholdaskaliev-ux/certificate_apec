import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import Certificate from "@/models/Certificate";
import Folder from "@/models/Folder";
import { requireAdmin } from "@/lib/auth";
import { isRateLimited, RATE_LIMITS } from "@/lib/rateLimit";
import { isObjectId } from "@/lib/sanitize";
import { jsonError, readJsonObject, serverError } from "@/lib/api";
import { audit } from "@/lib/audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_IDS = 500;

/**
 * Переместить сертификаты в папку (любого сотрудника) или в «Без папки» (folderId: null).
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

		const folder = folderId ? await Folder.findById(folderId).select("name").lean<{ name: string } | null>() : null;
		if (folderId && !folder) {
			return jsonError("Папка не найдена. Возможно, её удалили — обновите страницу.", 404);
		}

		const result = await Certificate.updateMany(
			{ _id: { $in: [...new Set(ids)] } },
			{ $set: { folderId } }
		);
		await audit(request, auth.session, "cert.move", `${result.modifiedCount} шт. → ${folder ? `«${folder.name}»` : "«Без папки»"}`);
		return NextResponse.json({ success: true, moved: result.modifiedCount, folderId });
	} catch (error) {
		return serverError("admin/move", error);
	}
}
