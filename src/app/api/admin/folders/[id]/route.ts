import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import Folder from "@/models/Folder";
import Certificate from "@/models/Certificate";
import { requireAdmin, AdminSession } from "@/lib/auth";
import { isRateLimited, RATE_LIMITS } from "@/lib/rateLimit";
import { cleanFolderName, isObjectId } from "@/lib/sanitize";
import { jsonError, readJsonObject, serverError, isDuplicateKey } from "@/lib/api";
import { audit } from "@/lib/audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** Папку может менять её владелец или суперадминистратор */
async function loadEditableFolder(id: string, session: AdminSession) {
	// Чужие папки для сотрудника «не существуют» — не раскрываем даже их наличие
	const filter = session.role === "superadmin" ? { _id: id } : { _id: id, ownerId: session.adminId };
	const folder = await Folder.findOne(filter);
	if (!folder) return { error: jsonError("Папка не найдена.", 404) };
	return { folder };
}

/** Переименовать папку */
export async function PATCH(request: NextRequest, { params }: Params) {
	const auth = await requireAdmin(request);
	if ("response" in auth) return auth.response;

	const { id } = await params;
	if (!isObjectId(id)) return jsonError("Неверный идентификатор.", 400);

	const body = await readJsonObject(request);
	const name = cleanFolderName(body?.name);
	if (!name) return jsonError("Название папки: от 1 до 80 символов.", 400);

	try {
		if (await isRateLimited(request, RATE_LIMITS.ADMIN_WRITE, auth.session.adminId)) {
			return jsonError("Слишком много запросов. Подождите минуту.", 429);
		}
		await connectDB();
		const result = await loadEditableFolder(id, auth.session);
		if (result.error) return result.error;

		const oldName = result.folder.name;
		result.folder.name = name;
		await result.folder.save();
		await audit(request, auth.session, "folder.rename", `«${oldName}» → «${name}»`);
		return NextResponse.json({ folder: { id, name, ownerId: result.folder.ownerId.toString() } });
	} catch (error) {
		if (isDuplicateKey(error)) return jsonError(`У владельца уже есть папка «${name}».`, 409);
		return serverError("admin/folders/patch", error);
	}
}

/** Удалить папку. Сертификаты из неё не удаляются, а переходят в общую папку (её видит суперадмин). */
export async function DELETE(request: NextRequest, { params }: Params) {
	const auth = await requireAdmin(request);
	if ("response" in auth) return auth.response;

	const { id } = await params;
	if (!isObjectId(id)) return jsonError("Неверный идентификатор.", 400);

	try {
		if (await isRateLimited(request, RATE_LIMITS.ADMIN_WRITE, auth.session.adminId)) {
			return jsonError("Слишком много запросов. Подождите минуту.", 429);
		}
		await connectDB();
		const result = await loadEditableFolder(id, auth.session);
		if (result.error) return result.error;

		const moved = await Certificate.updateMany({ folderId: id }, { $set: { folderId: null } });
		await result.folder.deleteOne();
		await audit(request, auth.session, "folder.delete", `«${result.folder.name}», сертификатов перенесено в общую папку: ${moved.modifiedCount}`);
		return NextResponse.json({ success: true, movedToRoot: moved.modifiedCount });
	} catch (error) {
		return serverError("admin/folders/delete", error);
	}
}
