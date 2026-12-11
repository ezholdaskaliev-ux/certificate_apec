import mongoose, { Schema, Document, Model } from "mongoose";

export type AdminRole = "superadmin" | "admin";

export interface IAdmin extends Document {
	username: string;
	/** superadmin управляет сотрудниками; у старых записей роли нет — это обычный admin */
	role: AdminRole;
	passwordHash: string;
	/** Время последней смены пароля. Сессии, выданные раньше, становятся недействительными. */
	passwordChangedAt?: Date;
	createdAt: Date;
}

const AdminSchema = new Schema<IAdmin>(
	{
		username: {
			type: String,
			required: true,
			unique: true,
			lowercase: true,
			trim: true,
			maxlength: 100,
		},
		passwordHash: { type: String, required: true },
		role: { type: String, enum: ["superadmin", "admin"], default: "admin" },
		passwordChangedAt: { type: Date },
		createdAt: { type: Date, default: Date.now },
	},
	{ versionKey: false }
);

const Admin: Model<IAdmin> =
	(mongoose.models.Admin as Model<IAdmin>) ||
	mongoose.model<IAdmin>("Admin", AdminSchema);

export default Admin;
