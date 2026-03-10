/**
 * Скрипт для создания администратора.
 * Запускайте ОДИН РАЗ после настройки .env.local:
 *
 *   npx ts-node --project tsconfig.json scripts/createAdmin.ts
 *
 * Или через tsx:
 *   npx tsx scripts/createAdmin.ts
 */

// Загружаем переменные окружения из .env.local
import { config } from "dotenv";
import { resolve } from "path";
config({ path: resolve(process.cwd(), ".env.local") });

import mongoose from "mongoose";
import bcrypt from "bcryptjs";

// ↓  Замените на нужные учётные данные администратора
const ADMIN_USERNAME = "AdApecCert2027+";
const ADMIN_PASSWORD = "Apec@2026+Dolly+";

async function main() {
	const uri = process.env.MONGODB_URI;
	if (!uri) {
		console.error("❌  MONGODB_URI не задан в .env.local");
		process.exit(1);
	}

	console.log("🔌  Подключение к MongoDB...");
	await mongoose.connect(uri);

	// Динамически импортируем модель (после подключения)
	const { default: Admin } = await import("../src/models/Admin.js").catch(
		() => import("../src/models/Admin")
	);

	// Проверяем не существует ли уже такой пользователь
	const existing = await Admin.findOne({ username: ADMIN_USERNAME.toLowerCase() });
	if (existing) {
		console.warn(`⚠️   Администратор "${ADMIN_USERNAME}" уже существует.`);
		await mongoose.disconnect();
		return;
	}

	const passwordHash = await bcrypt.hash(ADMIN_PASSWORD, 12);
	await Admin.create({ username: ADMIN_USERNAME.toLowerCase(), passwordHash });

	console.log(`✅  Администратор "${ADMIN_USERNAME}" создан успешно.`);
	console.log(`🔑  Пароль: ${ADMIN_PASSWORD}`);
	console.log(`⚠️   Запомните или смените пароль после первого входа!`);

	await mongoose.disconnect();
}

main().catch((e) => {
	console.error("❌  Ошибка:", e);
	process.exit(1);
});
