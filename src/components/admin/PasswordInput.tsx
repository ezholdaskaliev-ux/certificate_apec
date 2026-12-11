"use client";

import { useState } from "react";

interface Props {
	id: string;
	value: string;
	onChange: (value: string) => void;
	autoComplete: string;
	disabled?: boolean;
	/** Показать кнопку «Придумать» — генерирует надёжный пароль и показывает его */
	generate?: boolean;
}

function randomPassword(): string {
	const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
	const symbols = "!@#$%*+-?";
	const bytes = new Uint32Array(14);
	crypto.getRandomValues(bytes);
	const chars = [...bytes].map((b) => alphabet[b % alphabet.length]);
	// Гарантируем все 4 группы символов
	chars[3] = symbols[bytes[3] % symbols.length];
	chars[7] = String(2 + (bytes[7] % 8));
	chars[0] = "ABCDEFGHJKLMNPQRSTUVWXYZ"[bytes[0] % 24];
	chars[1] = "abcdefghijkmnopqrstuvwxyz"[bytes[1] % 25];
	return chars.join("");
}

/** Поле пароля с кнопкой «Показать» и, по желанию, генератором */
export default function PasswordInput({ id, value, onChange, autoComplete, disabled, generate }: Props) {
	const [visible, setVisible] = useState(false);

	return (
		<div className="password-input">
			<input
				id={id}
				className="input"
				type={visible ? "text" : "password"}
				value={value}
				onChange={(e) => onChange(e.target.value)}
				autoComplete={autoComplete}
				disabled={disabled}
				maxLength={200}
				spellCheck={false}
			/>
			<div className="password-input-actions">
				{generate && (
					<button
						type="button"
						className="text-btn"
						disabled={disabled}
						onClick={() => {
							onChange(randomPassword());
							setVisible(true);
						}}
					>
						Придумать
					</button>
				)}
				<button
					type="button"
					className="text-btn"
					onClick={() => setVisible((v) => !v)}
					aria-pressed={visible}
					aria-controls={id}
				>
					{visible ? "Скрыть" : "Показать"}
				</button>
			</div>
		</div>
	);
}
