"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function AdminLoginPage() {
	const router = useRouter();
	const [username, setUsername] = useState("");
	const [password, setPassword] = useState("");
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState("");

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!username.trim() || !password) {
			setError("Введите логин и пароль.");
			return;
		}

		setLoading(true);
		setError("");
		try {
			const res = await fetch("/api/admin/login", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ username, password }),
			});
			const data = await res.json().catch(() => ({}));
			if (!res.ok) {
				setError(data.error || "Не удалось войти.");
				setPassword("");
				return;
			}
			router.replace("/dolly/dashboard");
		} catch {
			setError("Нет соединения с сервером. Повторите попытку.");
		} finally {
			setLoading(false);
		}
	};

	return (
		<div className="login">
			<form className="login-card" onSubmit={handleSubmit} noValidate>
				<h1 className="login-title">Вход для сотрудников</h1>
				<p className="login-sub">Управление реестром сертификатов</p>

				{error && <div className="notice notice-error" role="alert">{error}</div>}

				<div className="field">
					<label className="field-label" htmlFor="admin-username">Логин</label>
					<input
						id="admin-username"
						type="text"
						className="input"
						value={username}
						onChange={(e) => setUsername(e.target.value)}
						autoComplete="username"
						autoFocus
						disabled={loading}
						maxLength={100}
						required
					/>
				</div>

				<div className="field">
					<label className="field-label" htmlFor="admin-password">Пароль</label>
					<input
						id="admin-password"
						type="password"
						className="input"
						value={password}
						onChange={(e) => setPassword(e.target.value)}
						autoComplete="current-password"
						disabled={loading}
						maxLength={200}
						required
					/>
				</div>

				<button type="submit" className="btn btn-primary btn-block" disabled={loading}>
					{loading ? <><span className="spinner" aria-hidden="true" />Входим…</> : "Войти"}
				</button>
			</form>
		</div>
	);
}
