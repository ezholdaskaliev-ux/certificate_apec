import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { connectDB } from "@/lib/mongodb";
import Admin from "@/models/Admin";
import { signToken, setSessionCookie } from "@/lib/auth";
import { isRateLimited, RATE_LIMITS } from "@/lib/rateLimit";
import { validateString } from "@/lib/sanitize";
import { readJsonObject } from "@/lib/api";
import { audit } from "@/lib/audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Настоящий bcrypt-хэш (cost 12) случайной строки. Сравниваем с ним, когда логин
 * не найден, чтобы ответ шёл столько же времени, сколько при неверном пароле,
 * и по задержке нельзя было понять, существует ли логин.
 */
const DUMMY_HASH = "$2b$12$Kw6ltvliROffYtxP9IHb6uETgdBXmn463xOSgObhpZkPfE4bNHP/q";

const INVALID = () =>
	NextResponse.json({ error: "Неверный логин или пароль." }, { status: 401 });

export async function POST(request: NextRequest) {
	const body = await readJsonObject(request);
	if (!body) return NextResponse.json({ error: "Неверный формат запроса." }, { status: 400 });

	const { username, password } = body;
	if (!validateString(username, 100) || !validateString(password, 200)) {
		return NextResponse.json({ error: "Введите логин и пароль." }, { status: 400 });
	}
	const login = username.toLowerCase().trim();

	try {
		// Лимит по IP и отдельно по логину (защита от перебора с разных адресов)
		const [byIp, byUser, byDay] = await Promise.all([
			isRateLimited(request, RATE_LIMITS.ADMIN_LOGIN),
			isRateLimited(request, RATE_LIMITS.ADMIN_LOGIN_USER, `user:${login}`),
			isRateLimited(request, RATE_LIMITS.ADMIN_LOGIN_DAY),
		]);
		if (byIp || byUser || byDay) {
			await audit(request, { adminId: null, username: login }, "login.blocked", "превышен лимит попыток");
			return NextResponse.json(
				{ error: "Слишком много попыток входа. Попробуйте через 15 минут." },
				{ status: 429 }
			);
		}

		await connectDB();
		const admin = await Admin.findOne({ username: login });

		const isValid = await bcrypt.compare(password, admin?.passwordHash ?? DUMMY_HASH);
		if (!admin || !isValid) {
			await audit(request, { adminId: null, username: login }, "login.fail", admin ? "неверный пароль" : "нет такого логина");
			return INVALID();
		}
		await audit(request, { adminId: admin._id.toString(), username: admin.username }, "login.success");

		const token = await signToken({ adminId: admin._id.toString(), username: admin.username });
		const response = NextResponse.json({ success: true });
		setSessionCookie(response, token);
		return response;
	} catch (error) {
		console.error("[admin/login] error:", error);
		return NextResponse.json({ error: "Внутренняя ошибка сервера." }, { status: 500 });
	}
}
