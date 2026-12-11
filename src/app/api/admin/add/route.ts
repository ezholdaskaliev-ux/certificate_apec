import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import Certificate from "@/models/Certificate";
import { checkTargetFolder } from "@/lib/access";
import { requireAdmin } from "@/lib/auth";
import { isRateLimited, RATE_LIMITS } from "@/lib/rateLimit";
import {
	sanitizeIIN,
	validateIIN,
	maskIIN,
	cleanText,
	validateFullName,
	validateCertNumber,
	parseIssueDate,
	isObjectId,
} from "@/lib/sanitize";
import { hashIIN } from "@/lib/hash";
import { readJsonObject } from "@/lib/api";
import { audit } from "@/lib/audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
	const auth = await requireAdmin(request);
	if ("response" in auth) return auth.response;

	try {
		if (await isRateLimited(request, RATE_LIMITS.ADMIN_WRITE, auth.session.adminId)) {
			return NextResponse.json({ error: "Слишком много запросов. Подождите минуту." }, { status: 429 });
		}

		const body = await readJsonObject(request);
		if (!body) return NextResponse.json({ error: "Неверный формат запроса." }, { status: 400 });

		const iin = sanitizeIIN(body.iin);
		if (!validateIIN(iin)) {
			return NextResponse.json({ error: "Неверный формат ИИН. Введите 12 цифр." }, { status: 400 });
		}

		const fullName = cleanText(body.fullName);
		if (!validateFullName(fullName)) {
			return NextResponse.json(
				{ error: "Укажите ФИО (только буквы, пробелы и дефис, до 300 символов)." },
				{ status: 400 }
			);
		}

		const certNumber = cleanText(body.certNumber);
		if (!validateCertNumber(certNumber)) {
			return NextResponse.json(
				{ error: "Неверный номер сертификата (буквы, цифры и знаки - / . _ №, до 100 символов)." },
				{ status: 400 }
			);
		}

		const issueDate = parseIssueDate(body.issueDate);
		if (!issueDate) {
			return NextResponse.json(
				{ error: "Неверная дата выдачи (не раньше 1990 года и не в будущем)." },
				{ status: 400 }
			);
		}

		const folderId = body.folderId ?? null;
		if (folderId !== null && !isObjectId(folderId)) {
			return NextResponse.json({ error: "Неверная папка." }, { status: 400 });
		}

		await connectDB();

		const target = await checkTargetFolder(auth.session, folderId);
		if ("error" in target) return NextResponse.json({ error: target.error }, { status: target.status });

		const duplicate = await Certificate.exists({ certNumber });
		if (duplicate) {
			return NextResponse.json(
				{ error: `Сертификат с номером «${certNumber}» уже есть в базе.` },
				{ status: 409 }
			);
		}

		const cert = await Certificate.create({
			iinHash: hashIIN(iin),
			hashVersion: 2,
			maskedIIN: maskIIN(iin),
			fullName,
			certNumber,
			issueDate,
			folderId,
			createdBy: auth.session.adminId,
		});

		await audit(request, auth.session, "cert.add", `№ ${certNumber}, ${fullName}`);

		return NextResponse.json({
			success: true,
			certificate: {
				id: cert._id.toString(),
				fullName: cert.fullName,
				certNumber: cert.certNumber,
				maskedIIN: cert.maskedIIN,
				issueDate: cert.issueDate,
				createdAt: cert.createdAt,
				folderId: cert.folderId ? cert.folderId.toString() : null,
			},
		});
	} catch (error) {
		console.error("[admin/add] error:", error);
		return NextResponse.json({ error: "Внутренняя ошибка сервера." }, { status: 500 });
	}
}
