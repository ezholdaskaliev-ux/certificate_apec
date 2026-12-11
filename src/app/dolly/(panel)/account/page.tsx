"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAdmin } from "@/components/admin/AdminContext";
import PasswordInput from "@/components/admin/PasswordInput";

const PASSWORD_RULES = "Не короче 10 символов, минимум 3 из 4 групп: строчные, заглавные, цифры, символы.";

async function patchMe(body: Record<string, string>) {
	try {
		const res = await fetch("/api/admin/me", {
			method: "PATCH",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(body),
		});
		const data = await res.json().catch(() => ({}));
		return { ok: res.ok, status: res.status, data };
	} catch {
		return { ok: false, status: 0, data: { error: "Нет соединения с сервером." } };
	}
}

export default function AccountPage() {
	const router = useRouter();
	const { me, setMe } = useAdmin();

	const [newUsername, setNewUsername] = useState("");
	const [loginPassword, setLoginPassword] = useState("");
	const [loginBusy, setLoginBusy] = useState(false);
	const [loginMsg, setLoginMsg] = useState<{ ok: boolean; text: string } | null>(null);

	const [currentPassword, setCurrentPassword] = useState("");
	const [newPassword, setNewPassword] = useState("");
	const [repeatPassword, setRepeatPassword] = useState("");
	const [pwBusy, setPwBusy] = useState(false);
	const [pwMsg, setPwMsg] = useState<{ ok: boolean; text: string } | null>(null);

	const changeLogin = async (e: React.FormEvent) => {
		e.preventDefault();
		setLoginMsg(null);
		if (!newUsername.trim()) return setLoginMsg({ ok: false, text: "Введите новый логин." });
		if (!loginPassword) return setLoginMsg({ ok: false, text: "Введите текущий пароль для подтверждения." });

		setLoginBusy(true);
		const result = await patchMe({ newUsername, currentPassword: loginPassword });
		setLoginBusy(false);
		if (result.status === 401) return router.replace("/dolly");
		if (!result.ok) return setLoginMsg({ ok: false, text: result.data.error || "Не удалось сменить логин." });

		setMe(result.data.me);
		setNewUsername("");
		setLoginPassword("");
		setLoginMsg({ ok: true, text: `Логин изменён. Теперь входите как «${result.data.me.username}».` });
	};

	const changePassword = async (e: React.FormEvent) => {
		e.preventDefault();
		setPwMsg(null);
		if (!currentPassword) return setPwMsg({ ok: false, text: "Введите текущий пароль." });
		if (!newPassword) return setPwMsg({ ok: false, text: "Введите новый пароль." });
		if (newPassword !== repeatPassword) return setPwMsg({ ok: false, text: "Новый пароль и повтор не совпадают." });

		setPwBusy(true);
		const result = await patchMe({ newPassword, currentPassword });
		setPwBusy(false);
		if (result.status === 401) return router.replace("/dolly");
		if (!result.ok) return setPwMsg({ ok: false, text: result.data.error || "Не удалось сменить пароль." });

		setCurrentPassword("");
		setNewPassword("");
		setRepeatPassword("");
		setPwMsg({ ok: true, text: "Пароль изменён. На других устройствах нужно будет войти заново." });
	};

	return (
		<div className="page-narrow">
			<div className="page-head">
				<h1 className="dash-title">Мой аккаунт</h1>
				<p className="dash-sub">
					{me ? <>Вы вошли как <strong>{me.username}</strong></> : "Загружаем…"}
				</p>
			</div>

			<section className="panel" aria-labelledby="login-title">
				<h2 id="login-title" className="panel-title">Сменить логин</h2>
				<form className="stack-form" onSubmit={changeLogin} noValidate>
					<div className="field">
						<label className="field-label" htmlFor="new-username">Новый логин</label>
						<input
							id="new-username"
							className="input"
							value={newUsername}
							onChange={(e) => setNewUsername(e.target.value)}
							autoComplete="username"
							maxLength={50}
							disabled={loginBusy}
						/>
						<span className="field-hint">От 3 до 50 символов: буквы, цифры и знаки . _ - @ +</span>
					</div>
					<div className="field">
						<label className="field-label" htmlFor="login-password">Текущий пароль</label>
						<PasswordInput
							id="login-password"
							value={loginPassword}
							onChange={setLoginPassword}
							autoComplete="current-password"
							disabled={loginBusy}
						/>
					</div>
					{loginMsg && (
						<div className={loginMsg.ok ? "notice notice-success" : "notice notice-error"} role={loginMsg.ok ? "status" : "alert"}>
							{loginMsg.text}
						</div>
					)}
					<div>
						<button type="submit" className="btn btn-primary" disabled={loginBusy}>
							{loginBusy ? <><span className="spinner" aria-hidden="true" />Сохраняем…</> : "Сменить логин"}
						</button>
					</div>
				</form>
			</section>

			<section className="panel" aria-labelledby="password-title">
				<h2 id="password-title" className="panel-title">Сменить пароль</h2>
				<form className="stack-form" onSubmit={changePassword} noValidate>
					<div className="field">
						<label className="field-label" htmlFor="current-password">Текущий пароль</label>
						<PasswordInput
							id="current-password"
							value={currentPassword}
							onChange={setCurrentPassword}
							autoComplete="current-password"
							disabled={pwBusy}
						/>
					</div>
					<div className="field">
						<label className="field-label" htmlFor="new-password">Новый пароль</label>
						<PasswordInput
							id="new-password"
							value={newPassword}
							onChange={setNewPassword}
							autoComplete="new-password"
							disabled={pwBusy}
							generate
						/>
						<span className="field-hint">{PASSWORD_RULES}</span>
					</div>
					<div className="field">
						<label className="field-label" htmlFor="repeat-password">Повторите новый пароль</label>
						<PasswordInput
							id="repeat-password"
							value={repeatPassword}
							onChange={setRepeatPassword}
							autoComplete="new-password"
							disabled={pwBusy}
						/>
					</div>
					{pwMsg && (
						<div className={pwMsg.ok ? "notice notice-success" : "notice notice-error"} role={pwMsg.ok ? "status" : "alert"}>
							{pwMsg.text}
						</div>
					)}
					<div>
						<button type="submit" className="btn btn-primary" disabled={pwBusy}>
							{pwBusy ? <><span className="spinner" aria-hidden="true" />Сохраняем…</> : "Сменить пароль"}
						</button>
					</div>
				</form>
			</section>
		</div>
	);
}
