import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { connectDB } from "@/lib/mongodb";
import Admin from "@/models/Admin";
import Folder from "@/models/Folder";
import { requireSuperAdmin } from "@/lib/auth";
import { isRateLimited, RATE_LIMITS } from "@/lib/rateLimit";
import { isObjectId } from "@/lib/sanitize";
import { checkPassword, normalizeUsername, USERNAME_RULES } from "@/lib/password";
import { jsonError, readJsonObject, serverError, isDuplicateKey } from "@/lib/api";
import { audit } from "@/lib/audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/**
 * Изменить сотрудника: { username?, password?, role? }.
 * Новый пароль завершает все сессии этого сотрудника.
 * Свою роль суперадмин снять не может (чтобы не остаться без суперадмина).
 */
export async function PATCH(request: NextRequest, { params }: Params) {
	const auth = await requireSuperAdmin(request);
	if ("response" in auth) return auth.response;

	const { id } = await params;
	if (!isObjectId(id)) return jsonError("Неверный идентификатор.", 400);
	const body = await readJsonObject(request);
	if (!body) return jsonError("Неверный формат запроса.", 400);

	const username = body.username !== undefined ? normalizeUsername(body.username) : undefined;
	if (username === null) return jsonError(USERNAME_RULES, 400);

	if (body.password !== undefined) {
		const problem = checkPassword(body.password);
		if (problem) return jsonError(problem, 400);
	}

	const role = body.role === undefined ? undefined : body.role === "superadmin" ? "superadmin" : "admin";
	if (role === "admin" && id === auth.session.adminId) {
		return jsonError("Нельзя снять роль суперадминистратора с самого себя.", 400);
	}

	try {
		if (await isRateLimited(request, RATE_LIMITS.ADMIN_WRITE, auth.session.adminId)) {
			return jsonError("Слишком много запросов. Подождите минуту.", 429);
		}
		await connectDB();
		const admin = await Admin.findById(id);
		if (!admin) return jsonError("Сотрудник не найден.", 404);

		if (username) admin.username = username;
		if (role) admin.role = role;
		if (body.password !== undefined) {
			admin.passwordHash = await bcrypt.hash(body.password as string, 12);
			admin.passwordChangedAt = new Date();
		}
		await admin.save();

		const changes = [
			username ? "логин" : "",
			role ? `роль: ${role}` : "",
			body.password !== undefined ? "пароль" : "",
		].filter(Boolean).join(", ");
		await audit(request, auth.session, "user.update", `«${admin.username}»: ${changes}`);
		return NextResponse.json({
			user: {
				id,
				username: admin.username,
				role: admin.role === "superadmin" ? "superadmin" : "admin",
				createdAt: admin.createdAt,
				passwordChangedAt: admin.passwordChangedAt ?? null,
			},
		});
	} catch (error) {
		if (isDuplicateKey(error)) return jsonError("Этот логин уже занят.", 409);
		return serverError("admin/users/patch", error);
	}
}

/**
 * Удалить сотрудника. Его папки (вместе с сертификатами) переходят
 * к суперадмину, который удаляет, с пометкой прежнего владельца в названии.
 */
export async function DELETE(request: NextRequest, { params }: Params) {
	const auth = await requireSuperAdmin(request);
	if ("response" in auth) return auth.response;

	const { id } = await params;
	if (!isObjectId(id)) return jsonError("Неверный идентификатор.", 400);
	if (id === auth.session.adminId) return jsonError("Нельзя удалить самого себя.", 400);

	try {
		if (await isRateLimited(request, RATE_LIMITS.ADMIN_WRITE, auth.session.adminId)) {
			return jsonError("Слишком много запросов. Подождите минуту.", 429);
		}
		await connectDB();
		const admin = await Admin.findById(id);
		if (!admin) return jsonError("Сотрудник не найден.", 404);

		const folders = await Folder.find({ ownerId: id });
		for (const folder of folders) {
			folder.ownerId = auth.session.adminId as unknown as typeof folder.ownerId;
			folder.name = `${folder.name} (${admin.username})`.slice(0, 80);
			try {
				await folder.save();
			} catch (error) {
				if (!isDuplicateKey(error)) throw error;
				folder.name = `${folder.name.slice(0, 70)} ${folder._id.toString().slice(-6)}`;
				await folder.save();
			}
		}

		await admin.deleteOne();
		await audit(request, auth.session, "user.delete", `«${admin.username}», папок передано: ${folders.length}`);
		return NextResponse.json({ success: true, foldersTransferred: folders.length });
	} catch (error) {
		return serverError("admin/users/delete", error);
	}
}
