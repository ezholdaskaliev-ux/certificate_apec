import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import Certificate from "@/models/Certificate";
import { getAdminSession } from "@/lib/auth";

export async function DELETE(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    const session = await getAdminSession(request);
    if (!session) {
        return NextResponse.json({ error: "Не авторизован." }, { status: 401 });
    }

    const { id } = await params;

    // Проверяем формат id (стандартный 24-символьный ObjectId для MongoDB)
    if (!/^[a-f0-9]{24}$/.test(id)) {
        return NextResponse.json(
            { error: "Неверный идентификатор." },
            { status: 400 }
        );
    }

    try {
        await connectDB();

        // findByIdAndDelete сам найдет и удалит запись в один запрос.
        // Если запись была, он её вернет, если нет - вернет null.
        const deletedCert = await Certificate.findByIdAndDelete(id);

        if (!deletedCert) {
            return NextResponse.json(
                { error: "Запись не найдена." },
                { status: 404 }
            );
        }

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error("[admin/delete] error:", error);
        return NextResponse.json(
            { error: "Внутренняя ошибка сервера." },
            { status: 500 }
        );
    }
}