import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/mongodb";
import Certificate from "@/models/Certificate";
import Folder from "@/models/Folder";
import Admin from "@/models/Admin";
import { requireAdmin } from "@/lib/auth";
import { serverError } from "@/lib/api";
import { isSuper, visibleCertificatesFilter, visibleFoldersFilter } from "@/lib/access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface CertDoc {
	_id: Types.ObjectId;
	fullName: string;
	certNumber: string;
	maskedIIN: string;
	issueDate: Date;
	createdAt: Date;
	folderId?: Types.ObjectId | null;
}

interface FolderDoc {
	_id: Types.ObjectId;
	name: string;
	ownerId: Types.ObjectId;
}

interface AdminDoc {
	_id: Types.ObjectId;
	username: string;
}

/**
 * Всё, что нужно реестру: кто я, сотрудники, папки и сертификаты.
 * Суперадмин получает всё, сотрудник — только свои папки и сертификаты в них.
 */
export async function GET(request: NextRequest) {
	const auth = await requireAdmin(request);
	if ("response" in auth) return auth.response;

	try {
		await connectDB();

		const session = auth.session;
		const [certFilter, folderFilter] = [await visibleCertificatesFilter(session), visibleFoldersFilter(session)];
		const [certs, folders, admins] = await Promise.all([
			Certificate.find(certFilter)
				.select("_id fullName certNumber maskedIIN issueDate createdAt folderId")
				.sort({ issueDate: -1, createdAt: -1 })
				.lean<CertDoc[]>(),
			Folder.find(folderFilter).select("_id name ownerId").sort({ name: 1 }).collation({ locale: "ru" }).lean<FolderDoc[]>(),
			Admin.find(isSuper(session) ? {} : { _id: session.adminId })
				.select("_id username")
				.sort({ username: 1 })
				.lean<AdminDoc[]>(),
		]);

		return NextResponse.json(
			{
				me: { id: auth.session.adminId, username: auth.session.username, role: auth.session.role },
				admins: admins.map((a) => ({ id: a._id.toString(), username: a.username })),
				folders: folders.map((f) => ({ id: f._id.toString(), name: f.name, ownerId: f.ownerId.toString() })),
				certificates: certs.map((c) => ({
					id: c._id.toString(),
					fullName: c.fullName,
					certNumber: c.certNumber,
					maskedIIN: c.maskedIIN,
					issueDate: c.issueDate,
					createdAt: c.createdAt,
					folderId: c.folderId ? c.folderId.toString() : null,
				})),
			},
			{ headers: { "Cache-Control": "no-store" } }
		);
	} catch (error) {
		return serverError("admin/list", error);
	}
}
