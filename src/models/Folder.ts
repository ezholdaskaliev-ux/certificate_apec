import mongoose, { Schema, Document, Model, Types } from "mongoose";

/** Папка сотрудника. Сертификат без папки (folderId = null) лежит в общей папке — её видит только суперадмин. */
export interface IFolder extends Document {
	name: string;
	ownerId: Types.ObjectId;
	createdAt: Date;
}

const FolderSchema = new Schema<IFolder>(
	{
		name: { type: String, required: true, trim: true, maxlength: 80 },
		ownerId: { type: Schema.Types.ObjectId, ref: "Admin", required: true, index: true },
		createdAt: { type: Date, default: Date.now },
	},
	{ versionKey: false }
);

// У одного сотрудника не может быть двух папок с одинаковым названием (без учёта регистра)
FolderSchema.index(
	{ ownerId: 1, name: 1 },
	{ unique: true, collation: { locale: "ru", strength: 2 } }
);

const Folder: Model<IFolder> =
	(mongoose.models.Folder as Model<IFolder>) || mongoose.model<IFolder>("Folder", FolderSchema);

export default Folder;
