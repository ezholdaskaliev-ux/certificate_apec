import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { Types } from "mongoose";
import { connectDB } from "@/lib/mongodb";
import Admin from "@/models/Admin";
import Folder from "@/models/Folder";
import { requireSuperAdmin } from "@/lib/auth";
import { isRateLimited, RATE_LIMITS } from "@/lib/rateLimit";
import { checkPassword, normalizeUsername, USERNAME_RULES } from "@/lib/password";
import { jsonError, readJsonObject, serverError, isDuplicateKey } from "@/lib/api";
import { audit } from "@/lib/audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface AdminDoc {
	_id: Types.ObjectId;
	username: string;
	role?: string;
	createdAt: Date;
	passwordChangedAt?: Date;
}

/** Список сотрудников (только суперадмин) */
export async function GET(request: NextRequest) {
	const auth = await requireSuperAdmin(request);
	if ("response" in auth) return auth.response;

	try {
		await connectDB();
		const [admins, folderCounts] = await Promise.all([
			Admin.find().select("_id username role createdAt passwordChangedAt").sort({ username: 1 }).lean<AdminDoc[]>(),
			Folder.aggregate<{ _id: Types.ObjectId; count: number }>([
				{ $group: { _id: "$ownerId", count: { $sum: 1 } } },
			]),
		]);
		const counts = new Map(folderCounts.map((f) => [f._id.toString(), f.count]));

		return NextResponse.json(
			{
				users: admins.map((a) => ({
					id: a._id.toString(),
					username: a.username,
					role: a.role === "superadmin" ? "superadmin" : "admin",
					createdAt: a.createdAt,
					passwordChangedAt: a.passwordChangedAt ?? null,
					folders: counts.get(a._id.toString()) ?? 0,
				})),
			},
			{ headers: { "Cache-Control": "no-store" } }
		);
	} catch (error) {
		return serverError("admin/users", error);
	}
}

/** Создать сотрудника. Тело: { username, password, role } */
export async function POST(request: NextRequest) {
	const auth = await requireSuperAdmin(request);
	if ("response" in auth) return auth.response;

	const body = await readJsonObject(request);
	const username = normalizeUsername(body?.username);
	if (!username) return jsonError(USERNAME_RULES, 400);
	const problem = checkPassword(body?.password);
	if (problem) return jsonError(problem, 400);
	const role = body?.role === "superadmin" ? "superadmin" : "admin";

	try {
		if (await isRateLimited(request, RATE_LIMITS.ADMIN_WRITE, auth.session.adminId)) {
			return jsonError("Слишком много запросов. Подождите минуту.", 429);
		}
		await connectDB();
		const admin = await Admin.create({
			username,
			role,
			passwordHash: await bcrypt.hash(body!.password as string, 12),
			passwordChangedAt: new Date(),
		});
		await audit(request, auth.session, "user.create", `«${username}», роль: ${role}`);
		return NextResponse.json({
			user: {
				id: admin._id.toString(),
				username: admin.username,
				role,
				createdAt: admin.createdAt,
				passwordChangedAt: admin.passwordChangedAt,
				folders: 0,
			},
		});
	} catch (error) {
		if (isDuplicateKey(error)) return jsonError("Этот логин уже занят.", 409);
		return serverError("admin/users/post", error);
	}
}
