import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/mongodb";
import AuditLog from "@/models/AuditLog";
import { requireSuperAdmin } from "@/lib/auth";
import { serverError } from "@/lib/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface LogDoc {
	_id: Types.ObjectId;
	at: Date;
	actorName: string;
	action: string;
	details: string;
	ip: string;
}

/** Последние события журнала (только суперадмин). ?only=security — только входы и учётные записи. */
export async function GET(request: NextRequest) {
	const auth = await requireSuperAdmin(request);
	if ("response" in auth) return auth.response;

	const onlySecurity = request.nextUrl.searchParams.get("only") === "security";

	try {
		await connectDB();
		const filter = onlySecurity ? { action: { $regex: /^(login|account|user)\./ } } : {};
		const logs = await AuditLog.find(filter).sort({ at: -1 }).limit(300).lean<LogDoc[]>();
		return NextResponse.json(
			{
				logs: logs.map((l) => ({
					id: l._id.toString(),
					at: l.at,
					actor: l.actorName,
					action: l.action,
					details: l.details,
					ip: l.ip,
				})),
			},
			{ headers: { "Cache-Control": "no-store" } }
		);
	} catch (error) {
		return serverError("admin/audit", error);
	}
}
