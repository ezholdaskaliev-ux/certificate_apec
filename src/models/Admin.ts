import mongoose, { Schema, Document, Model } from "mongoose";

export interface IAdmin extends Document {
	username: string;
	passwordHash: string;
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
		passwordHash: {
			type: String,
			required: true,
		},
		createdAt: {
			type: Date,
			default: Date.now,
		},
	},
	{
		versionKey: false,
	}
);

const Admin: Model<IAdmin> =
	mongoose.models.Admin || mongoose.model<IAdmin>("Admin", AdminSchema);

export default Admin;
