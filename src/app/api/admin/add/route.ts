import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import Certificate from "@/models/Certificate";
import { getAdminSession } from "@/lib/auth";
import { isRateLimited, RATE_LIMITS } from "@/lib/rateLimit";
import { validateIIN, sanitizeIIN, maskIIN } from "@/lib/sanitize";
import { hashIIN } from "@/lib/hash";

export const runtime = "nodejs";

// Отключаем встроенный body parser Next.js (оставляем, хотя для JSON это не так критично, как для файлов)
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
    // 1. Проверяем сессию администратора
    const session = await getAdminSession(request);
    if (!session) {
        return NextResponse.json({ error: "Не авторизован." }, { status: 401 });
    }

    // 2. Rate limiting для добавления записей
    if (isRateLimited(request, RATE_LIMITS.UPLOAD)) {
        return NextResponse.json(
            { error: "Слишком много запросов." },
            { status: 429 }
        );
    }

    try {
        // 3. Получаем данные из тела запроса в формате JSON
        const body = await request.json();
        const { iin, fullName, certNumber, issueDate } = body;

        // 4. Валидация ИИН
        const cleanIIN = sanitizeIIN(iin ?? "");
        if (!validateIIN(cleanIIN)) {
            return NextResponse.json(
                { error: "Неверный формат ИИН. Введите 12 цифр." },
                { status: 400 }
            );
        }

        // 5. Валидация текстовых полей
        if (!fullName?.trim() || !certNumber?.trim() || !issueDate) {
            return NextResponse.json(
                { error: "Все поля (ФИО, номер сертификата, дата) обязательны для заполнения." },
                { status: 400 }
            );
        }

        // 6. Подключаемся к базе данных
        await connectDB();

        // 7. Хешируем и маскируем ИИН для безопасности
        const iinHash = hashIIN(cleanIIN);
        const maskedIIN = maskIIN(cleanIIN);

        // 8. Создаём запись в MongoDB
        const cert = await Certificate.create({
            iinHash,
            maskedIIN,
            fullName: fullName.trim(),
            certNumber: certNumber.trim(),
            issueDate: new Date(issueDate) // Сохраняем строку как объект Date (или просто строку, зависит от твоей схемы)
        });

        // 9. Возвращаем успешный ответ
        return NextResponse.json({
            success: true,
            id: cert._id.toString(),
            fullName: cert.fullName,
            certNumber: cert.certNumber,
            maskedIIN: cert.maskedIIN,
        });

    } catch (error) {
        console.error("[admin/add] error:", error);
        return NextResponse.json(
            { error: "Внутренняя ошибка сервера." },
            { status: 500 }
        );
    }
}