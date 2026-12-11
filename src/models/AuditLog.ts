import mongoose, { Schema, Model } from "mongoose";

/**
 * Журнал действий в админке: входы (в том числе неудачные), изменения реестра,
 * папок и сотрудников. Записи хранятся 1 год и удаляются автоматически.
 */
export interface IAuditLog {
	at: Date;
	actorId: string | null;
	actorName: string;
	action: string;
	details: string;
	ip: string;
}

const AuditLogSchema = new Schema<IAuditLog>(
	{
		at: { type: Date, default: Date.now, expires: 60 * 60 * 24 * 365 },
		actorId: { type: String, default: null },
		actorName: { type: String, required: true, maxlength: 100 },
		action: { type: String, required: true, maxlength: 50, index: true },
		details: { type: String, default: "", maxlength: 500 },
		ip: { type: String, default: "", maxlength: 64 },
	},
	{ versionKey: false }
);

const AuditLog: Model<IAuditLog> =
	(mongoose.models.AuditLog as Model<IAuditLog>) || mongoose.model<IAuditLog>("AuditLog", AuditLogSchema);

export default AuditLog;
