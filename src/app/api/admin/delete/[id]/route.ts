import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import Certificate from "@/models/Certificate";
import { requireAdmin } from "@/lib/auth";
import { isRateLimited, RATE_LIMITS } from "@/lib/rateLimit";
import { audit } from "@/lib/audit";
import { visibleCertificatesFilter } from "@/lib/access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(
	request: NextRequest,
	{ params }: { params: Promise<{ id: string }> }
) {
	const auth = await requireAdmin(request);
	if ("response" in auth) return auth.response;

	const { id } = await params;

	// Стандартный 24-символьный ObjectId MongoDB
	if (!/^[a-f0-9]{24}$/.test(id)) {
		return NextResponse.json({ error: "Неверный идентификатор." }, { status: 400 });
	}

	try {
		if (await isRateLimited(request, RATE_LIMITS.ADMIN_WRITE, auth.session.adminId)) {
			return NextResponse.json({ error: "Слишком много запросов. Подождите минуту." }, { status: 429 });
		}

		await connectDB();
		const deleted = await Certificate.findOneAndDelete({ _id: id, ...(await visibleCertificatesFilter(auth.session)) });
		if (!deleted) {
			return NextResponse.json({ error: "Запись не найдена." }, { status: 404 });
		}

		await audit(request, auth.session, "cert.delete", `№ ${deleted.certNumber}, ${deleted.fullName}`);
		return NextResponse.json({ success: true });
	} catch (error) {
		console.error("[admin/delete] error:", error);
		return NextResponse.json({ error: "Внутренняя ошибка сервера." }, { status: 500 });
	}
}
