import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import Certificate from "@/models/Certificate";
import { getAdminSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
    const session = await getAdminSession(request);
    if (!session) {
        return NextResponse.json({ error: "Не авторизован." }, { status: 401 });
    }

    try {
        await connectDB();

        // 1. Выбираем из базы только нужные нам текстовые поля
        // Если в твоей схеме MongoDB дата добавления записи называется uploadedAt, 
        // можешь поменять createdAt обратно на uploadedAt в сортировке и селекте.
        const certs = await Certificate.find()
            .select("_id fullName certNumber maskedIIN issueDate createdAt")
            .sort({ createdAt: -1 }) 
            .lean();

        // 2. Формируем массив объектов для фронтенда
        const result = certs.map((c: any) => ({
            id: c._id.toString(),
            fullName: c.fullName,
            certNumber: c.certNumber,
            maskedIIN: c.maskedIIN,
            issueDate: c.issueDate,
        }));

        return NextResponse.json({ certificates: result });
    } catch (error) {
        console.error("[admin/list] error:", error);
        return NextResponse.json(
            { error: "Внутренняя ошибка сервера." },
            { status: 500 }
        );
    }
}