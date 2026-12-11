"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

interface LogEntry {
	id: string;
	at: string;
	actor: string;
	action: string;
	details: string;
	ip: string;
}

const ACTION_LABEL: Record<string, string> = {
	"login.success": "Вход",
	"login.fail": "Неудачный вход",
	"login.blocked": "Вход заблокирован",
	"cert.add": "Добавлен сертификат",
	"cert.delete": "Удалён сертификат",
	"cert.move": "Перемещение",
	"folder.create": "Создана папка",
	"folder.rename": "Папка переименована",
	"folder.delete": "Удалена папка",
	"account.username": "Сменён свой логин",
	"account.password": "Сменён свой пароль",
	"user.create": "Добавлен сотрудник",
	"user.update": "Изменён сотрудник",
	"user.delete": "Удалён сотрудник",
};

const WARN = new Set(["login.fail", "login.blocked", "cert.delete", "folder.delete", "user.delete"]);

async function fetchLog(onlySecurity: boolean) {
	try {
		const res = await fetch(`/api/admin/audit${onlySecurity ? "?only=security" : ""}`, { cache: "no-store" });
		const data = await res.json().catch(() => ({}));
		return { status: res.status, ok: res.ok, data };
	} catch {
		return { status: 0, ok: false, data: { error: "Нет соединения с сервером." } };
	}
}

export default function LogPage() {
	const router = useRouter();
	const [onlySecurity, setOnlySecurity] = useState(false);
	const [logs, setLogs] = useState<LogEntry[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState("");

	useEffect(() => {
		fetchLog(onlySecurity).then((result) => {
			setLoading(false);
			if (result.status === 401) return router.replace("/dolly");
			if (result.status === 403) return router.replace("/dolly/dashboard");
			if (!result.ok) return setError(result.data.error || "Не удалось загрузить журнал.");
			setError("");
			setLogs(result.data.logs);
		});
	}, [onlySecurity, router]);

	return (
		<div className="page-wide">
			<div className="page-head">
				<h1 className="dash-title">Журнал действий</h1>
				<p className="dash-sub">Последние 300 событий: входы, изменения реестра, папок и сотрудников. Хранится 1 год.</p>
			</div>

			<section className="panel panel-table" aria-label="Журнал">
				<div className="table-toolbar">
					<label className="check-label">
						<input
							type="checkbox"
							className="checkbox"
							checked={onlySecurity}
							onChange={(e) => {
								setLoading(true);
								setOnlySecurity(e.target.checked);
							}}
						/>
						Только входы и учётные записи
					</label>
				</div>

				{error && <div className="notice notice-error table-notice" role="alert">{error}</div>}

				{loading ? (
					<div className="empty">Загружаем журнал…</div>
				) : logs.length === 0 ? (
					<div className="empty">
						<p className="empty-title">Событий пока нет</p>
					</div>
				) : (
					<div className="table-wrap">
						<table className="table">
							<thead>
								<tr>
									<th scope="col">Когда</th>
									<th scope="col">Кто</th>
									<th scope="col">Событие</th>
									<th scope="col">Подробности</th>
									<th scope="col">IP</th>
								</tr>
							</thead>
							<tbody>
								{logs.map((l) => (
									<tr key={l.id}>
										<td className="cell-date">
											{new Date(l.at).toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })}
										</td>
										<td className="cell-name">{l.actor}</td>
										<td>
											<span className={WARN.has(l.action) ? "log-badge is-warn" : "log-badge"}>
												{ACTION_LABEL[l.action] ?? l.action}
											</span>
										</td>
										<td className="cell-details">{l.details || "—"}</td>
										<td className="cell-iin">{l.ip}</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
				)}
			</section>
		</div>
	);
}
