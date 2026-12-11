import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import Certificate from "@/models/Certificate";
import { validateIIN, sanitizeIIN } from "@/lib/sanitize";
import { hashIIN, legacyHashIIN } from "@/lib/hash";
import { isRateLimited, RATE_LIMITS } from "@/lib/rateLimit";
import { readJsonObject } from "@/lib/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface CertDoc {
	_id: { toString(): string };
	fullName: string;
	certNumber: string;
	issueDate: Date;
}

export async function POST(request: NextRequest) {
	const body = await readJsonObject(request);
	if (!body) return NextResponse.json({ error: "Неверный формат запроса." }, { status: 400 });

	const iin = sanitizeIIN(body?.iin);
	if (!validateIIN(iin)) {
		return NextResponse.json({ error: "Неверный формат ИИН. Введите 12 цифр." }, { status: 400 });
	}

	try {
		const [perMinute, perDay] = await Promise.all([
			isRateLimited(request, RATE_LIMITS.LOOKUP),
			isRateLimited(request, RATE_LIMITS.LOOKUP_DAY),
		]);
		if (perMinute || perDay) {
			return NextResponse.json(
				{ error: "Слишком много запросов. Попробуйте позже." },
				{ status: 429 }
			);
		}

		await connectDB();

		const iinHash = hashIIN(iin);
		const legacyHash = legacyHashIIN(iin);

		// Ищем и по новому (HMAC), и по старому (SHA-256) хэшу
		const certificates = await Certificate.find({ iinHash: { $in: [iinHash, legacyHash] } })
			.select("_id fullName certNumber issueDate")
			.sort({ issueDate: -1 })
			.lean<CertDoc[]>();

		// Переводим найденные старые записи на новый хэш
		await Certificate.updateMany(
			{ iinHash: legacyHash },
			{ $set: { iinHash, hashVersion: 2 } }
		);

		if (certificates.length === 0) {
			return NextResponse.json(
				{ error: "Сертификаты по этому ИИН не найдены. Если вы уверены, что проходили обучение, обратитесь в учебный центр." },
				{ status: 404 }
			);
		}

		const result = certificates.map((c) => ({
			id: c._id.toString(),
			fullName: c.fullName,
			certNumber: c.certNumber,
			issueDate: c.issueDate,
		}));

		return NextResponse.json(
			{ certificates: result },
			{ headers: { "Cache-Control": "no-store" } }
		);
	} catch (error) {
		console.error("[lookup] error:", error);
		return NextResponse.json({ error: "Внутренняя ошибка сервера." }, { status: 500 });
	}
}
