/**
 * Перевод старых записей (ИИН захэширован обычным SHA-256) на новый HMAC-хэш.
 *
 * Сам ИИН в базе не хранится, поэтому скрипт восстанавливает его из старого хэша
 * перебором всех корректных ИИН (дата рождения + век/пол + номер + контрольная цифра).
 * Именно поэтому старый хэш небезопасен — и именно поэтому его нужно заменить.
 * Найденный ИИН дополнительно сверяется с маской (последние 4 цифры) в записи.
 *
 *   npm run migrate-iin -- --dry-run            только показать, что будет сделано
 *   npm run migrate-iin                         выполнить миграцию
 *   npm run migrate-iin -- --from=1930 --to=2015   диапазон годов рождения (по умолчанию 1935–2015)
 *
 * Требует IIN_PEPPER в .env.local (тот же, что в Vercel!).
 * Записи, которые не удалось сопоставить, продолжат работать: они переведутся
 * на новый хэш автоматически, когда человек проверит свой сертификат на сайте.
 */

import { config } from "dotenv";
import { resolve } from "path";
config({ path: resolve(process.cwd(), ".env.local") });

import os from "os";
import { Worker } from "worker_threads";
import mongoose from "mongoose";

// Код воркера — обычный JS, чтобы не зависеть от загрузчика TypeScript
const WORKER_CODE = `
const { parentPort, workerData } = require("worker_threads");
const { createHash } = require("crypto");
const { years, targets } = workerData;
const wanted = new Set(targets);
const W1 = [1,2,3,4,5,6,7,8,9,10,11];
const W2 = [3,4,5,6,7,8,9,10,11,1,2];
const found = [];
const d = new Array(12);
for (const year of years) {
  const century = Math.floor(year / 100);
  const genders = century === 18 ? [1,2] : century === 19 ? [3,4] : [5,6];
  const yy = year % 100;
  for (let month = 1; month <= 12; month++) {
    const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
    for (let day = 1; day <= days; day++) {
      d[0] = Math.floor(yy / 10); d[1] = yy % 10;
      d[2] = Math.floor(month / 10); d[3] = month % 10;
      d[4] = Math.floor(day / 10); d[5] = day % 10;
      for (const g of genders) {
        d[6] = g;
        let base1 = 0, base2 = 0;
        for (let i = 0; i < 7; i++) { base1 += d[i] * W1[i]; base2 += d[i] * W2[i]; }
        for (let serial = 0; serial < 10000; serial++) {
          d[7] = Math.floor(serial / 1000); d[8] = Math.floor(serial / 100) % 10;
          d[9] = Math.floor(serial / 10) % 10; d[10] = serial % 10;
          let s = (base1 + d[7]*W1[7] + d[8]*W1[8] + d[9]*W1[9] + d[10]*W1[10]) % 11;
          if (s === 10) {
            s = (base2 + d[7]*W2[7] + d[8]*W2[8] + d[9]*W2[9] + d[10]*W2[10]) % 11;
            if (s === 10) continue;
          }
          d[11] = s;
          const iin = d.join("");
          const h = createHash("sha256").update(iin).digest("hex");
          if (wanted.has(h)) found.push({ hash: h, iin });
        }
      }
    }
  }
  parentPort.postMessage({ type: "year", year });
}
parentPort.postMessage({ type: "done", found });
`;

function runWorker(years: number[], targets: string[], onYear: () => void) {
	return new Promise<{ hash: string; iin: string }[]>((resolvePromise, reject) => {
		const worker = new Worker(WORKER_CODE, { eval: true, workerData: { years, targets } });
		worker.on("message", (msg) => {
			if (msg.type === "year") onYear();
			else resolvePromise(msg.found);
		});
		worker.on("error", reject);
	});
}

function argValue(name: string, fallback: number): number {
	const raw = process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1];
	const n = raw ? Number(raw) : fallback;
	return Number.isInteger(n) ? n : fallback;
}

async function main() {
	const dryRun = process.argv.includes("--dry-run");
	const fromYear = argValue("from", 1935);
	const toYear = argValue("to", 2015);

	const uri = process.env.MONGODB_URI;
	if (!uri) throw new Error("MONGODB_URI не задан в .env.local");

	const { hashIIN } = await import("../src/lib/hash");
	hashIIN("000000000000"); // проверяем, что IIN_PEPPER задан, до начала работы

	await mongoose.connect(uri);
	const { default: Certificate } = await import("../src/models/Certificate");

	const legacy = await Certificate.find({ hashVersion: { $ne: 2 } })
		.select("_id iinHash maskedIIN certNumber")
		.lean();

	console.log(`Записей со старым хэшем: ${legacy.length}`);
	if (legacy.length === 0) {
		await mongoose.disconnect();
		return;
	}

	const targets = [...new Set(legacy.map((c) => c.iinHash))];
	const years: number[] = [];
	for (let y = fromYear; y <= toYear; y++) years.push(y);

	const threads = Math.max(1, Math.min(os.cpus().length, years.length));
	const chunks: number[][] = Array.from({ length: threads }, () => []);
	years.forEach((y, i) => chunks[i % threads].push(y));

	console.log(`Подбор ИИН для годов рождения ${fromYear}–${toYear} в ${threads} потоках, это займёт несколько минут...`);
	let doneYears = 0;
	const started = Date.now();
	const results = await Promise.all(
		chunks.map((chunk) =>
			runWorker(chunk, targets, () => {
				doneYears++;
				process.stdout.write(`\r  годов обработано: ${doneYears}/${years.length}`);
			})
		)
	);
	console.log(`\n  готово за ${Math.round((Date.now() - started) / 1000)} с`);

	const iinByHash = new Map(results.flat().map((r) => [r.hash, r.iin]));

	let migrated = 0;
	const unmatched: string[] = [];
	for (const cert of legacy) {
		const iin = iinByHash.get(cert.iinHash);
		// Сверяем с маской — защита от случайных совпадений и чужих данных
		if (!iin || cert.maskedIIN !== `****-****-${iin.slice(8)}`) {
			unmatched.push(cert.certNumber);
			continue;
		}
		if (!dryRun) {
			await Certificate.updateOne(
				{ _id: cert._id, iinHash: cert.iinHash },
				{ $set: { iinHash: hashIIN(iin), hashVersion: 2 } }
			);
		}
		migrated++;
	}

	console.log(`${dryRun ? "[dry-run] Можно перевести" : "✅  Переведено"} на новый хэш: ${migrated}`);
	if (unmatched.length) {
		console.log(`⚠️   Не сопоставлено: ${unmatched.length} (возможно, год рождения вне диапазона или запись уже на новом хэше).`);
		console.log(`    Номера сертификатов: ${unmatched.slice(0, 50).join(", ")}${unmatched.length > 50 ? " ..." : ""}`);
	}

	await mongoose.disconnect();
}

main().catch(async (e) => {
	console.error("❌  Ошибка:", e instanceof Error ? e.message : e);
	await mongoose.disconnect().catch(() => {});
	process.exit(1);
});
