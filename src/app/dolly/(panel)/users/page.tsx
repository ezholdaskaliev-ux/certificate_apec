"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAdmin } from "@/components/admin/AdminContext";
import PasswordInput from "@/components/admin/PasswordInput";

interface User {
	id: string;
	username: string;
	role: "superadmin" | "admin";
	createdAt: string;
	passwordChangedAt: string | null;
	folders: number;
}

const ROLE_LABEL = { superadmin: "Суперадминистратор", admin: "Сотрудник" } as const;

function formatDate(value?: string | null) {
	if (!value) return "—";
	const date = new Date(value);
	return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric" });
}

async function call<T>(url: string, method = "GET", body?: unknown) {
	try {
		const res = await fetch(url, {
			method,
			cache: "no-store",
			headers: body ? { "Content-Type": "application/json" } : undefined,
			body: body ? JSON.stringify(body) : undefined,
		});
		const data = await res.json().catch(() => ({}));
		return { ok: res.ok, status: res.status, data: data as T & { error?: string } };
	} catch {
		return { ok: false, status: 0, data: { error: "Нет соединения с сервером." } as T & { error?: string } };
	}
}

export default function UsersPage() {
	const router = useRouter();
	const { me } = useAdmin();

	const [users, setUsers] = useState<User[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState("");
	const [notice, setNotice] = useState("");

	// Новый сотрудник
	const [username, setUsername] = useState("");
	const [password, setPassword] = useState("");
	const [role, setRole] = useState<User["role"]>("admin");
	const [creating, setCreating] = useState(false);
	const [createError, setCreateError] = useState("");

	// Действия в строке
	const [resetId, setResetId] = useState<string | null>(null);
	const [resetPassword, setResetPassword] = useState("");
	const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
	const [busyId, setBusyId] = useState<string | null>(null);
	const [rowError, setRowError] = useState<{ id: string; text: string } | null>(null);

	const load = useCallback(() => {
		call<{ users: User[] }>("/api/admin/users").then((result) => {
			setLoading(false);
			if (result.status === 401) return router.replace("/dolly");
			if (result.status === 403) return router.replace("/dolly/dashboard");
			if (!result.ok) return setError(result.data.error || "Не удалось загрузить сотрудников.");
			setError("");
			setUsers(result.data.users);
		});
	}, [router]);

	useEffect(() => {
		load();
	}, [load]);

	const handleCreate = async (e: React.FormEvent) => {
		e.preventDefault();
		setCreateError("");
		setNotice("");
		if (!username.trim()) return setCreateError("Введите логин.");
		if (!password) return setCreateError("Введите или придумайте пароль.");

		setCreating(true);
		const result = await call<{ user: User }>("/api/admin/users", "POST", { username, password, role });
		setCreating(false);
		if (result.status === 401) return router.replace("/dolly");
		if (!result.ok) return setCreateError(result.data.error || "Не удалось добавить сотрудника.");

		setUsers((prev) => [...prev, result.data.user].sort((a, b) => a.username.localeCompare(b.username, "ru")));
		setNotice(`Сотрудник «${result.data.user.username}» добавлен. Передайте ему логин и пароль лично.`);
		setUsername("");
		setPassword("");
		setRole("admin");
	};

	const updateUser = async (id: string, body: Record<string, string>, success: string) => {
		setBusyId(id);
		setRowError(null);
		setNotice("");
		const result = await call<{ user: User }>(`/api/admin/users/${id}`, "PATCH", body);
		setBusyId(null);
		if (result.status === 401) return router.replace("/dolly");
		if (!result.ok) return setRowError({ id, text: result.data.error || "Не удалось сохранить." });
		setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, ...result.data.user, folders: u.folders } : u)));
		setNotice(success);
		setResetId(null);
		setResetPassword("");
	};

	const handleDelete = async (user: User) => {
		setBusyId(user.id);
		setRowError(null);
		setNotice("");
		const result = await call<{ foldersTransferred: number }>(`/api/admin/users/${user.id}`, "DELETE");
		setBusyId(null);
		setConfirmDeleteId(null);
		if (result.status === 401) return router.replace("/dolly");
		if (!result.ok) return setRowError({ id: user.id, text: result.data.error || "Не удалось удалить." });
		setUsers((prev) => prev.filter((u) => u.id !== user.id));
		const moved = result.data.foldersTransferred;
		setNotice(
			`Сотрудник «${user.username}» удалён.${moved ? ` Его папки (${moved}) перешли к вам с пометкой «(${user.username})».` : ""}`
		);
	};

	return (
		<div className="page-wide">
			<div className="page-head">
				<h1 className="dash-title">Сотрудники</h1>
				<p className="dash-sub">Кто может входить в админку. Видно только суперадминистратору.</p>
			</div>

			<section className="panel" aria-labelledby="new-user-title">
				<h2 id="new-user-title" className="panel-title">Новый сотрудник</h2>
				<form className="user-form" onSubmit={handleCreate} noValidate>
					<div className="field">
						<label className="field-label" htmlFor="user-login">Логин</label>
						<input
							id="user-login"
							className="input"
							value={username}
							onChange={(e) => setUsername(e.target.value)}
							autoComplete="off"
							maxLength={50}
							disabled={creating}
						/>
					</div>
					<div className="field">
						<label className="field-label" htmlFor="user-password">Пароль</label>
						<PasswordInput
							id="user-password"
							value={password}
							onChange={setPassword}
							autoComplete="new-password"
							disabled={creating}
							generate
						/>
					</div>
					<div className="field">
						<label className="field-label" htmlFor="user-role">Роль</label>
						<select
							id="user-role"
							className="input select"
							value={role}
							onChange={(e) => setRole(e.target.value as User["role"])}
							disabled={creating}
						>
							<option value="admin">Сотрудник</option>
							<option value="superadmin">Суперадминистратор</option>
						</select>
					</div>
					<div className="add-actions">
						<button type="submit" className="btn btn-primary" disabled={creating}>
							{creating ? <><span className="spinner" aria-hidden="true" />Добавляем…</> : "Добавить сотрудника"}
						</button>
					</div>
				</form>
				<p className="field-hint form-footnote">
					Пароль: не короче 10 символов, минимум 3 из 4 групп — строчные, заглавные, цифры, символы.
					Сотрудник сможет сменить его сам в разделе «Мой аккаунт».
				</p>
				{createError && <div className="notice notice-error" role="alert">{createError}</div>}
			</section>

			<section className="panel panel-table" aria-labelledby="users-title">
				<div className="table-head">
					<div className="table-head-title">
						<h2 id="users-title" className="panel-title">Все сотрудники</h2>
						<p className="table-head-sub">{loading ? "Загружаем…" : `Всего: ${users.length}`}</p>
					</div>
				</div>

				<div aria-live="polite">
					{notice && <div className="notice notice-success table-notice" role="status">{notice}</div>}
					{error && <div className="notice notice-error table-notice" role="alert">{error}</div>}
				</div>

				{!loading && users.length > 0 && (
					<div className="table-wrap">
						<table className="table">
							<thead>
								<tr>
									<th scope="col">Логин</th>
									<th scope="col">Роль</th>
									<th scope="col">Папок</th>
									<th scope="col">Добавлен</th>
									<th scope="col">Пароль менялся</th>
									<th scope="col"><span className="sr-only">Действия</span></th>
								</tr>
							</thead>
							<tbody>
								{users.map((user) => {
									const self = user.id === me?.id;
									const busy = busyId === user.id;
									return (
										<tr key={user.id}>
											<td className="cell-name">
												{user.username}
												{self && <span className="you-badge">это вы</span>}
											</td>
											<td>
												<span className={user.role === "superadmin" ? "role-badge is-super" : "role-badge"}>
													{ROLE_LABEL[user.role]}
												</span>
											</td>
											<td className="cell-num">{user.folders}</td>
											<td className="cell-date">{formatDate(user.createdAt)}</td>
											<td className="cell-date cell-muted">{formatDate(user.passwordChangedAt)}</td>
											<td className="cell-actions">
												{resetId === user.id ? (
													<form
														className="inline-form"
														onSubmit={(e) => {
															e.preventDefault();
															updateUser(user.id, { password: resetPassword }, `Пароль сотрудника «${user.username}» изменён. Его открытые сессии завершены.`);
														}}
													>
														<PasswordInput
															id={`reset-${user.id}`}
															value={resetPassword}
															onChange={setResetPassword}
															autoComplete="new-password"
															disabled={busy}
															generate
														/>
														<button type="submit" className="btn btn-primary btn-sm" disabled={busy || !resetPassword}>
															{busy ? "Сохраняем…" : "Сохранить"}
														</button>
														<button type="button" className="btn btn-ghost btn-sm" onClick={() => setResetId(null)} disabled={busy}>
															Отмена
														</button>
													</form>
												) : confirmDeleteId === user.id ? (
													<span className="confirm">
														<span className="confirm-text">
															{user.folders ? `Удалить? Его папки (${user.folders}) перейдут к вам.` : "Удалить сотрудника?"}
														</span>
														<button type="button" className="btn btn-danger btn-sm" onClick={() => handleDelete(user)} disabled={busy}>
															{busy ? "Удаляем…" : "Удалить"}
														</button>
														<button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirmDeleteId(null)} disabled={busy}>
															Отмена
														</button>
													</span>
												) : (
													<span className="row-actions">
														<button
															type="button"
															className="btn btn-ghost btn-sm"
															onClick={() => {
																setResetId(user.id);
																setResetPassword("");
																setConfirmDeleteId(null);
																setRowError(null);
															}}
														>
															Сменить пароль
														</button>
														{!self && (
															<button
																type="button"
																className="btn btn-ghost btn-sm"
																disabled={busy}
																onClick={() =>
																	updateUser(
																		user.id,
																		{ role: user.role === "superadmin" ? "admin" : "superadmin" },
																		user.role === "superadmin"
																			? `«${user.username}» теперь обычный сотрудник.`
																			: `«${user.username}» теперь суперадминистратор.`
																	)
																}
															>
																{user.role === "superadmin" ? "Сделать сотрудником" : "Сделать суперадмином"}
															</button>
														)}
														{!self && (
															<button
																type="button"
																className="btn btn-ghost btn-sm btn-ghost-danger"
																onClick={() => {
																	setConfirmDeleteId(user.id);
																	setResetId(null);
																	setRowError(null);
																}}
															>
																Удалить
															</button>
														)}
													</span>
												)}
												{rowError?.id === user.id && <div className="row-error" role="alert">{rowError.text}</div>}
											</td>
										</tr>
									);
								})}
							</tbody>
						</table>
					</div>
				)}
			</section>
		</div>
	);
}
