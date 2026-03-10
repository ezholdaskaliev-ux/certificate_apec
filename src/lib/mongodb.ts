import mongoose from "mongoose";

/**
 * MongoDB connection singleton.
 * Читает MONGODB_URI из .env.local — НЕ попадает в клиентский бандл.
 * Используется только в серверных route handlers.
 */

// ↓ Вставьте свой MongoDB URL в файл .env.local (переменная MONGODB_URI)
const MONGODB_URI = process.env.MONGODB_URI!;

if (!MONGODB_URI) {
	throw new Error(
		"Переменная MONGODB_URI не задана в .env.local. " +
		"Добавьте: MONGODB_URI=mongodb+srv://..."
	);
}

interface MongooseCache {
	conn: typeof mongoose | null;
	promise: Promise<typeof mongoose> | null;
}

// Кешируем соединение чтобы не плодить подключения при hot-reload
const globalWithMongoose = global as typeof globalThis & {
	_mongooseCache: MongooseCache;
};

if (!globalWithMongoose._mongooseCache) {
	globalWithMongoose._mongooseCache = { conn: null, promise: null };
}

const cached = globalWithMongoose._mongooseCache;

export async function connectDB(): Promise<typeof mongoose> {
	if (cached.conn) return cached.conn;

	if (!cached.promise) {
		cached.promise = mongoose.connect(MONGODB_URI, {
			bufferCommands: false,
		});
	}

	cached.conn = await cached.promise;
	return cached.conn;
}
