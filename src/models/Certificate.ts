import mongoose, { Schema, Document, Model, Types } from "mongoose";

export interface ICertificate extends Document {
	iinHash: string;       // HMAC-SHA256 ИИН (см. src/lib/hash.ts)
	hashVersion?: number;  // 2 — HMAC; отсутствует у старых записей с обычным SHA-256
	maskedIIN: string;     // Маскированный ИИН (последние 4 цифры)
	fullName: string;      // ФИО
	certNumber: string;    // Номер сертификата
	issueDate: Date;       // Дата выдачи
	folderId: Types.ObjectId | null;    // Папка (null — общая папка, её видит только суперадмин)
	createdBy?: Types.ObjectId;         // Кто добавил запись
	createdAt: Date;       // Дата добавления записи
}

const CertificateSchema = new Schema<ICertificate>(
	{
		iinHash: { type: String, required: true, index: true },
		hashVersion: { type: Number },
		maskedIIN: { type: String, required: true },
		fullName: { type: String, required: true, maxlength: 300 },
		certNumber: { type: String, required: true, maxlength: 100, index: true },
		issueDate: { type: Date, required: true },
		folderId: { type: Schema.Types.ObjectId, ref: "Folder", default: null, index: true },
		createdBy: { type: Schema.Types.ObjectId, ref: "Admin" },
		createdAt: { type: Date, default: Date.now },
	},
	{ versionKey: false }
);

const Certificate: Model<ICertificate> =
	(mongoose.models.Certificate as Model<ICertificate>) ||
	mongoose.model<ICertificate>("Certificate", CertificateSchema);

export default Certificate;
