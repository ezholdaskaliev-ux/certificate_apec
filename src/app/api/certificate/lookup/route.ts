import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import Certificate from "@/models/Certificate";
import { validateIIN, sanitizeIIN } from "@/lib/sanitize";
import { hashIIN } from "@/lib/hash";
import { isRateLimited, RATE_LIMITS } from "@/lib/rateLimit";

export async function POST(request: NextRequest) {
    // Rate limiting
    if (isRateLimited(request, RATE_LIMITS.LOOKUP)) {
        return NextResponse.json(
            { error: "Слишком много запросов. Попробуйте позже." },
            { status: 429 }
        );
    }

    let body: { iin?: string };
    try {
        body = await request.json();
    } catch {
        return NextResponse.json({ error: "Неверный формат запроса." }, { status: 400 });
    }

    const rawIIN = sanitizeIIN(body.iin ?? "");

    // Валидация ИИН (12 цифр)
    if (!validateIIN(rawIIN)) {
        return NextResponse.json(
            { error: "Неверный формат ИИН. Введите 12 цифр." },
            { status: 400 }
        );
    }

    try {
        await connectDB();

        const iinHash = hashIIN(rawIIN);

        // Ищем все сертификаты по хэшу ИИН, но запрашиваем НОВЫЕ текстовые поля
        const certificates = await Certificate.find({ iinHash })
            .select("_id fullName certNumber issueDate createdAt")
            .lean();

        if (!certificates || certificates.length === 0) {
            // Специально пишем расплывчатое сообщение чтобы не раскрывать информацию
            return NextResponse.json(
                { error: "Сертификаты не найдены. Обратитесь к администратору." },
                { status: 404 }
            );
        }

        // Возвращаем только публичные метаданные (без хэшей)
        const result = certificates.map((c: any) => ({
            id: c._id.toString(),
            fullName: c.fullName,
            certNumber: c.certNumber,
            issueDate: c.issueDate,
        }));

        return NextResponse.json({ certificates: result });
    } catch (error) {
        console.error("[lookup] DB error:", error);
        return NextResponse.json(
            { error: "Внутренняя ошибка сервера." },
            { status: 500 }
        );
    }
}