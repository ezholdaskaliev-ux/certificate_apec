import { NextRequest } from "next/server";
import AuditLog from "@/models/AuditLog";
import { getClientIp } from "@/lib/rateLimit";

export type AuditAction =
	| "login.success"
	| "login.fail"
	| "login.blocked"
	| "cert.add"
	| "cert.delete"
	| "cert.move"
	| "folder.create"
	| "folder.rename"
	| "folder.delete"
	| "account.username"
	| "account.password"
	| "user.create"
	| "user.update"
	| "user.delete";

/**
 * Записывает событие в журнал. Ошибка записи не должна ломать основное действие,
 * поэтому она только логируется.
 */
export async function audit(
	request: NextRequest,
	actor: { adminId: string | null; username: string },
	action: AuditAction,
	details = ""
): Promise<void> {
	try {
		await AuditLog.create({
			actorId: actor.adminId,
			actorName: actor.username.slice(0, 100),
			action,
			details: details.slice(0, 500),
			ip: getClientIp(request).slice(0, 64),
		});
	} catch (error) {
		console.error("[audit] не удалось записать событие:", action, error);
	}
}
