/**
 * Создание администратора или смена его пароля.
 * Пароль НЕ хранится в коде: он вводится скрыто в терминале
 * (или берётся из переменной окружения ADMIN_PASSWORD).
 *
 *   npm run create-admin -- <логин>            создать сотрудника
 *   npm run create-admin -- <логин> --super    создать суперадминистратора
 *                                              (или сделать суперадмином существующего, вместе с --reset)
 *   npm run create-admin -- <логин> --reset    сменить пароль существующему
 *                                              (все его активные сессии будут завершены)
 *   npm run create-admin -- --list             показать всех администраторов
 *   npm run create-admin -- <логин> --delete   удалить администратора
 */

import { config } from "dotenv";
import { resolve } from "path";
config({ path: resolve(process.cwd(), ".env.local") });

import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { checkPassword, normalizeUsername, USERNAME_RULES } from "../src/lib/password";

/** Читает строку из терминала, не показывая вводимые символы */
function promptHidden(question: string): Promise<string> {
	return new Promise((resolvePromise, reject) => {
		const stdin = process.stdin;
		if (!stdin.isTTY) {
			reject(new Error("Нет интерактивного терминала. Передайте пароль через ADMIN_PASSWORD."));
			return;
		}
		process.stdout.write(question);
		stdin.setRawMode(true);
		stdin.resume();
		stdin.setEncoding("utf8");
		let value = "";
		const onData = (chunk: string) => {
			for (const ch of chunk) {
				if (ch === "\r" || ch === "\n") {
					stdin.setRawMode(false);
					stdin.pause();
					stdin.off("data", onData);
					process.stdout.write("\n");
					resolvePromise(value);
					return;
				}
				if (ch === "\u0003") {
					// Ctrl+C
					stdin.setRawMode(false);
					process.stdout.write("\n");
					process.exit(130);
				}
				if (ch === "\u007f" || ch === "\b") value = value.slice(0, -1);
				else value += ch;
			}
		};
		stdin.on("data", onData);
	});
}

async function main() {
	const args = process.argv.slice(2);
	const reset = args.includes("--reset");
	const list = args.includes("--list");
	const remove = args.includes("--delete");
	const makeSuper = args.includes("--super");
	const rawUsername = args.find((a) => !a.startsWith("--"));
	const username = normalizeUsername(rawUsername) ?? "";

	if (!list && !username) {
		console.error("Использование: npm run create-admin -- <логин> [--super] [--reset | --delete]  |  --list");
		if (rawUsername) console.error(USERNAME_RULES);
		process.exit(1);
	}

	const uri = process.env.MONGODB_URI;
	if (!uri) {
		console.error("❌  MONGODB_URI не задан в .env.local");
		process.exit(1);
	}

	// Пароль спрашиваем до подключения к базе — только когда он нужен
	let password = "";
	if (!list && !remove) {
		password = process.env.ADMIN_PASSWORD ?? "";
		if (!password) {
			password = await promptHidden("Новый пароль: ");
			const repeat = await promptHidden("Повторите пароль: ");
			if (password !== repeat) {
				console.error("❌  Пароли не совпадают.");
				process.exit(1);
			}
		}
		const problem = checkPassword(password);
		if (problem) {
			console.error(`❌  ${problem}`);
			process.exit(1);
		}
	}

	console.log("🔌  Подключение к MongoDB...");
	await mongoose.connect(uri);
	const { default: Admin } = await import("../src/models/Admin");

	if (list) {
		const admins = await Admin.find().select("username role createdAt passwordChangedAt").lean();
		console.log(`Администраторов: ${admins.length}`);
		for (const a of admins) {
			const changed = a.passwordChangedAt ? a.passwordChangedAt.toISOString().slice(0, 10) : "никогда";
			const role = a.role === "superadmin" ? "суперадмин" : "сотрудник";
			console.log(`  • ${a.username}  [${role}]  (создан ${a.createdAt.toISOString().slice(0, 10)}, пароль менялся: ${changed})`);
		}
	} else if (remove) {
		const res = await Admin.deleteOne({ username });
		console.log(res.deletedCount ? `✅  Администратор "${username}" удалён.` : `⚠️   Администратор "${username}" не найден.`);
	} else {
		const passwordHash = await bcrypt.hash(password, 12);
		const existing = await Admin.findOne({ username });
		if (existing && !reset) {
			console.error(`⚠️   Администратор "${username}" уже существует. Чтобы сменить пароль, добавьте --reset.`);
		} else if (existing) {
			existing.passwordHash = passwordHash;
			existing.passwordChangedAt = new Date();
			if (makeSuper) existing.role = "superadmin";
			await existing.save();
			console.log(`✅  Пароль "${username}" изменён${makeSuper ? ", роль: суперадминистратор" : ""}. Все его старые сессии завершены.`);
		} else {
			const role = makeSuper ? "superadmin" : "admin";
			await Admin.create({ username, role, passwordHash, passwordChangedAt: new Date() });
			console.log(`✅  ${makeSuper ? "Суперадминистратор" : "Сотрудник"} "${username}" создан. Вход: /dolly`);
		}
	}

	await mongoose.disconnect();
}

main().catch(async (e) => {
	console.error("❌  Ошибка:", e instanceof Error ? e.message : e);
	await mongoose.disconnect().catch(() => {});
	process.exit(1);
});
