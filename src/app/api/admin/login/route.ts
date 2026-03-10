import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import Admin from "@/models/Admin";
import { signToken, setSessionCookie } from "@/lib/auth";
import { isRateLimited, RATE_LIMITS } from "@/lib/rateLimit";
import { validateString } from "@/lib/sanitize";
import bcrypt from "bcryptjs";

export async function POST(request: NextRequest) {
	// Строгий rate limiting для логина (5 попыток / 5 минут)
	if (isRateLimited(request, RATE_LIMITS.ADMIN_LOGIN)) {
		return NextResponse.json(
			{ error: "Слишком много попыток. Попробуйте через 5 минут." },
			{ status: 429 }
		);
	}

	let body: { username?: string; password?: string };
	try {
		body = await request.json();
	} catch {
		return NextResponse.json({ error: "Неверный формат запроса." }, { status: 400 });
	}

	const { username, password } = body;

	if (!validateString(username, 100) || !validateString(password, 200)) {
		return NextResponse.json(
			{ error: "Введите логин и пароль." },
			{ status: 400 }
		);
	}

	try {
		await connectDB();

		const admin = await Admin.findOne({
			username: username.toLowerCase().trim(),
		});

		// Расплывчатое сообщение — не говорим что именно не то (логин или пароль)
		if (!admin) {
			// Имитируем задержку bcrypt даже если пользователь не найден (timing attack protection)
			await bcrypt.compare(password, "$2b$12$notarealhashbutneedstobe.valid.");
			return NextResponse.json(
				{ error: "Неверные учётные данные." },
				{ status: 401 }
			);
		}

		const isValid = await bcrypt.compare(password, admin.passwordHash);
		if (!isValid) {
			return NextResponse.json(
				{ error: "Неверные учётные данные." },
				{ status: 401 }
			);
		}

		const token = await signToken({
			adminId: admin._id.toString(),
			username: admin.username,
		});

		const response = NextResponse.json({ success: true });
		setSessionCookie(response, token);
		return response;
	} catch (error) {
		console.error("[admin/login] error:", error);
		return NextResponse.json(
			{ error: "Внутренняя ошибка сервера." },
			{ status: 500 }
		);
	}
}
