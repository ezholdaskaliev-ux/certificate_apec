import mongoose, { Schema, Model } from "mongoose";

/**
 * Счётчики rate limit в MongoDB.
 * На Vercel каждый запрос может попасть в новый инстанс, поэтому счётчики
 * в памяти процесса не работают — храним их в базе.
 * Записи удаляются автоматически TTL-индексом после окончания окна.
 */
export interface IRateLimit {
	key: string;
	count: number;
	expiresAt: Date;
}

const RateLimitSchema = new Schema<IRateLimit>(
	{
		key: { type: String, required: true, unique: true },
		count: { type: Number, required: true, default: 0 },
		expiresAt: { type: Date, required: true, expires: 0 },
	},
	{ versionKey: false }
);

const RateLimit: Model<IRateLimit> =
	(mongoose.models.RateLimit as Model<IRateLimit>) ||
	mongoose.model<IRateLimit>("RateLimit", RateLimitSchema);

export default RateLimit;
