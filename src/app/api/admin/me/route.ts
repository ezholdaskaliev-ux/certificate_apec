import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { connectDB } from "@/lib/mongodb";
import Admin from "@/models/Admin";
import { requireAdmin, signToken, setSessionCookie } from "@/lib/auth";
import { isRateLimited, RATE_LIMITS } from "@/lib/rateLimit";
import { checkPassword, normalizeUsername, USERNAME_RULES } from "@/lib/password";
import { jsonError, readJsonObject, serverError, isDuplicateKey } from "@/lib/api";
import { audit } from "@/lib/audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Кто я */
export async function GET(request: NextRequest) {
	const auth = await requireAdmin(request);
	if ("response" in auth) return auth.response;
	const { adminId, username, role } = auth.session;
	return NextResponse.json({ me: { id: adminId, username, role } }, { headers: { "Cache-Control": "no-store" } });
}

/**
 * Смена своего логина и/или пароля.
 * Тело: { currentPassword, newUsername?, newPassword? }
 * После смены пароля все остальные сессии завершаются, текущая продлевается новым токеном.
 */
export async function PATCH(request: NextRequest) {
	const auth = await requireAdmin(request);
	if ("response" in auth) return auth.response;

	const body = await readJsonObject(request);
	const currentPassword = body?.currentPassword;
	if (typeof currentPassword !== "string" || !currentPassword) {
		return jsonError("Введите текущий пароль.", 400);
	}

	const wantsUsername = body?.newUsername !== undefined && body?.newUsername !== "";
	const wantsPassword = body?.newPassword !== undefined && body?.newPassword !== "";
	if (!wantsUsername && !wantsPassword) return jsonError("Нечего менять.", 400);

	const newUsername = wantsUsername ? normalizeUsername(body?.newUsername) : null;
	if (wantsUsername && !newUsername) return jsonError(USERNAME_RULES, 400);

	if (wantsPassword) {
		const problem = checkPassword(body?.newPassword);
		if (problem) return jsonError(problem, 400);
		if (body?.newPassword === currentPassword) return jsonError("Новый пароль совпадает с текущим.", 400);
	}

	try {
		if (await isRateLimited(request, RATE_LIMITS.PASSWORD_CHECK, `me:${auth.session.adminId}`)) {
			return jsonError("Слишком много попыток. Попробуйте через 15 минут.", 429);
		}

		await connectDB();
		const admin = await Admin.findById(auth.session.adminId);
		if (!admin) return jsonError("Не авторизован.", 401);

		if (!(await bcrypt.compare(currentPassword, admin.passwordHash))) {
			return jsonError("Текущий пароль введён неверно.", 400);
		}

		const oldUsername = admin.username;
		if (newUsername) admin.username = newUsername;
		if (wantsPassword) {
			admin.passwordHash = await bcrypt.hash(body!.newPassword as string, 12);
			admin.passwordChangedAt = new Date();
		}
		await admin.save();
		if (newUsername && newUsername !== oldUsername) {
			await audit(request, auth.session, "account.username", `«${oldUsername}» → «${newUsername}»`);
		}
		if (wantsPassword) await audit(request, auth.session, "account.password");

		const response = NextResponse.json({
			me: { id: admin._id.toString(), username: admin.username, role: auth.session.role },
		});
		// Новый токен: старые (на других устройствах) после смены пароля станут недействительны
		setSessionCookie(response, await signToken({ adminId: admin._id.toString(), username: admin.username }));
		return response;
	} catch (error) {
		if (isDuplicateKey(error)) return jsonError("Этот логин уже занят.", 409);
		return serverError("admin/me", error);
	}
}
