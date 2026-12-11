import { Types } from "mongoose";
import Folder from "@/models/Folder";
import Certificate from "@/models/Certificate";
import type { AdminSession } from "@/lib/auth";

/**
 * Правила видимости:
 * - суперадмин видит всё: общую папку (сертификаты без папки) и папки всех сотрудников;
 * - сотрудник видит только свои папки и сертификаты в них.
 */

export const isSuper = (session: AdminSession) => session.role === "superadmin";

/** id папок, принадлежащих сотруднику */
export async function ownFolderIds(adminId: string): Promise<Types.ObjectId[]> {
	const folders = await Folder.find({ ownerId: adminId }).select("_id").lean<{ _id: Types.ObjectId }[]>();
	return folders.map((f) => f._id);
}

/** Фильтр MongoDB по сертификатам, которые видит этот пользователь */
export async function visibleCertificatesFilter(session: AdminSession): Promise<Record<string, unknown>> {
	if (isSuper(session)) return {};
	return { folderId: { $in: await ownFolderIds(session.adminId) } };
}

/** Фильтр MongoDB по папкам, которые видит этот пользователь */
export function visibleFoldersFilter(session: AdminSession): Record<string, unknown> {
	return isSuper(session) ? {} : { ownerId: session.adminId };
}

/**
 * Может ли пользователь положить сертификат в эту папку.
 * null — общая папка: только суперадмин. Иначе папка должна существовать,
 * а у обычного сотрудника — принадлежать ему.
 * Возвращает текст ошибки или null, если можно.
 */
export async function checkTargetFolder(
	session: AdminSession,
	folderId: string | null
): Promise<{ error: string; status: number } | { name: string | null }> {
	if (folderId === null) {
		return isSuper(session)
			? { name: null }
			: { error: "Выберите одну из своих папок.", status: 400 };
	}
	const folder = await Folder.findOne({ _id: folderId, ...visibleFoldersFilter(session) })
		.select("name")
		.lean<{ name: string } | null>();
	if (!folder) return { error: "Папка не найдена. Обновите страницу.", status: 404 };
	return { name: folder.name };
}

/** Сколько из перечисленных сертификатов пользователь не видит (0 — все доступны) */
export async function countInaccessible(session: AdminSession, ids: string[]): Promise<number> {
	if (isSuper(session)) return 0;
	const visible = await Certificate.countDocuments({ _id: { $in: ids }, ...(await visibleCertificatesFilter(session)) });
	return ids.length - visible;
}
