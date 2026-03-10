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

			const data = await res.json();

			if (!res.ok) {
				setError(data.error || "Ошибка входа.");
				return;
			}

			router.push("/admin/dashboard");
		} catch {
			setError("Ошибка соединения. Попробуйте позже.");
		} finally {
			setLoading(false);
		}
	};

	return (
		<div className="admin-page">
			<div className="admin-login-card">
				{/* Лого */}
				<div className="admin-login-logo">
					<div className="admin-login-logo-icon" aria-hidden="true">◈</div>
					<div>
						<div className="admin-login-logo-text">APEC Certificates</div>
						<div className="admin-login-logo-sub">Панель администратора</div>
					</div>
				</div>

				<h1 className="admin-login-title">Вход</h1>
				<p className="admin-login-sub">Введите ваши учётные данные для доступа</p>

				{error && (
					<div className="admin-error" role="alert">{error}</div>
				)}

				<form onSubmit={handleSubmit} noValidate>
					<div className="admin-form-group">
						<label className="admin-label" htmlFor="admin-username">
							Логин
						</label>
						<input
							id="admin-username"
							type="text"
							className="admin-input"
							value={username}
							onChange={(e) => setUsername(e.target.value)}
							autoComplete="username"
							disabled={loading}
							maxLength={100}
							required
						/>
					</div>

					<div className="admin-form-group">
						<label className="admin-label" htmlFor="admin-password">
							Пароль
						</label>
						<input
							id="admin-password"
							type="password"
							className="admin-input"
							value={password}
							onChange={(e) => setPassword(e.target.value)}
							autoComplete="current-password"
							disabled={loading}
							maxLength={200}
							required
						/>
					</div>

					<button
						id="admin-login-btn"
						type="submit"
						className="admin-btn"
						disabled={loading}
						aria-busy={loading}
					>
						{loading ? "Вход..." : "Войти"}
					</button>
				</form>
			</div>
		</div>
	);
}
