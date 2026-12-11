import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import Folder from "@/models/Folder";
import { requireAdmin } from "@/lib/auth";
import { isRateLimited, RATE_LIMITS } from "@/lib/rateLimit";
import { cleanFolderName } from "@/lib/sanitize";
import { jsonError, readJsonObject, serverError, isDuplicateKey } from "@/lib/api";
import { audit } from "@/lib/audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Создать папку. Папка всегда принадлежит тому, кто её создал. */
export async function POST(request: NextRequest) {
	const auth = await requireAdmin(request);
	if ("response" in auth) return auth.response;

	const body = await readJsonObject(request);
	const name = cleanFolderName(body?.name);
	if (!name) return jsonError("Название папки: от 1 до 80 символов.", 400);

	try {
		if (await isRateLimited(request, RATE_LIMITS.ADMIN_WRITE, auth.session.adminId)) {
			return jsonError("Слишком много запросов. Подождите минуту.", 429);
		}
		await connectDB();
		const folder = await Folder.create({ name, ownerId: auth.session.adminId });
		await audit(request, auth.session, "folder.create", `«${name}»`);
		return NextResponse.json({
			folder: { id: folder._id.toString(), name: folder.name, ownerId: auth.session.adminId },
		});
	} catch (error) {
		if (isDuplicateKey(error)) return jsonError(`У вас уже есть папка «${name}».`, 409);
		return serverError("admin/folders", error);
	}
}
