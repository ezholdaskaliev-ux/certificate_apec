"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { FolderGroup, plural } from "./folders";

interface Props {
	/** Сколько сертификатов перемещаем */
	count: number;
	/** Подпись к перемещаемому: ФИО, если сертификат один */
	subject?: string;
	/** Папка, где все выбранные сертификаты лежат сейчас (undefined — разные папки) */
	currentFolderId?: string | null;
	groups: FolderGroup[];
	counts: Map<string | null, number>;
	/** Можно ли перемещать в общую папку (только суперадмин) */
	allowRoot: boolean;
	busy: boolean;
	error: string;
	onMove: (folderId: string | null) => void;
	onClose: () => void;
}

const ROOT = "__root__";

/** Окно выбора папки для перемещения. Папки разделены на «Мои» и по сотрудникам. */
export default function MoveDialog({ count, subject, currentFolderId, groups, counts, allowRoot, busy, error, onMove, onClose }: Props) {
	const dialogRef = useRef<HTMLDialogElement>(null);
	const [target, setTarget] = useState<string | null>(null);
	const [query, setQuery] = useState("");

	useEffect(() => {
		const dialog = dialogRef.current;
		if (dialog && !dialog.open) dialog.showModal();
	}, []);

	const totalFolders = groups.reduce((n, g) => n + g.folders.length, 0);
	const q = query.trim().toLowerCase();
	const visibleGroups = useMemo(
		() =>
			groups
				.map((g) => ({
					...g,
					folders: q
						? g.folders.filter((f) => f.name.toLowerCase().includes(q) || g.title.toLowerCase().includes(q))
						: g.folders,
				}))
				.filter((g) => g.mine || g.folders.length > 0),
		[groups, q]
	);

	const isCurrent = (id: string | null) => currentFolderId !== undefined && currentFolderId === id;

	const option = (id: string | null, label: string, hint?: string) => {
		const key = id ?? ROOT;
		const current = isCurrent(id);
		return (
			<li key={key}>
				<button
					type="button"
					className="move-option"
					aria-pressed={target === key}
					disabled={current || busy}
					onClick={() => setTarget(key)}
				>
					<span className="move-option-icon" aria-hidden="true">
						{id === null ? <InboxIcon /> : <FolderIcon />}
					</span>
					<span className="move-option-name">{label}</span>
					<span className="move-option-meta">
						{current ? "сейчас здесь" : hint ?? `${counts.get(id) ?? 0}`}
					</span>
				</button>
			</li>
		);
	};

	return (
		<dialog
			ref={dialogRef}
			className="dialog"
			aria-labelledby="move-title"
			onClose={onClose}
			onCancel={(e) => {
				if (busy) e.preventDefault();
			}}
		>
			<div className="dialog-head">
				<h2 id="move-title" className="dialog-title">
					{count === 1 ? "Переместить сертификат" : `Переместить ${count} ${plural(count, "сертификат", "сертификата", "сертификатов")}`}
				</h2>
				{subject && <p className="dialog-sub">{subject}</p>}
			</div>

			{totalFolders > 6 && (
				<div className="dialog-search">
					<input
						type="search"
						className="input"
						placeholder="Найти папку или сотрудника"
						aria-label="Найти папку"
						value={query}
						onChange={(e) => setQuery(e.target.value)}
						autoFocus
					/>
				</div>
			)}

			<div className="dialog-body">
				{!q && allowRoot && (
					<ul className="move-list">{option(null, "Общая папка", undefined)}</ul>
				)}

				{visibleGroups.map((group) => (
					<section key={group.key} className="move-group">
						<h3 className={group.mine ? "move-group-title is-mine" : "move-group-title"}>
							{group.mine ? (
								"Мои папки"
							) : (
								<>
									<span className="owner-badge" aria-hidden="true">{group.title.slice(0, 1).toUpperCase()}</span>
									Папки сотрудника {group.title}
								</>
							)}
						</h3>
						{group.folders.length === 0 ? (
							<p className="move-empty">
								{allowRoot ? "У вас пока нет папок." : "Других ваших папок нет."} Создайте папку в списке слева.
							</p>
						) : (
							<ul className="move-list">
								{group.folders.map((f) => option(f.id, f.name))}
							</ul>
						)}
					</section>
				))}

				{q && visibleGroups.every((g) => g.folders.length === 0) && (
					<p className="move-empty">Папок по запросу «{query}» нет.</p>
				)}
			</div>

			{error && <div className="notice notice-error dialog-notice" role="alert">{error}</div>}

			<div className="dialog-foot">
				<button type="button" className="btn btn-ghost" onClick={() => dialogRef.current?.close()} disabled={busy}>
					Отмена
				</button>
				<button
					type="button"
					className="btn btn-primary"
					disabled={!target || busy}
					onClick={() => onMove(target === ROOT ? null : target)}
				>
					{busy ? <><span className="spinner" aria-hidden="true" />Перемещаем…</> : "Переместить"}
				</button>
			</div>
		</dialog>
	);
}

export function FolderIcon() {
	return (
		<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
			<path d="M2.5 5.5a1.5 1.5 0 0 1 1.5-1.5h3.6l1.8 2H16a1.5 1.5 0 0 1 1.5 1.5v7a1.5 1.5 0 0 1-1.5 1.5H4a1.5 1.5 0 0 1-1.5-1.5z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
		</svg>
	);
}

export function InboxIcon() {
	return (
		<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
			<path d="M3 11l2-6.5h10L17 11v4.5H3z M3 11h4l1 2h4l1-2h4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
		</svg>
	);
}

export function StackIcon() {
	return (
		<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
			<path d="M10 3l7 3.5-7 3.5-7-3.5z M3 10l7 3.5 7-3.5 M3 13.5L10 17l7-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
		</svg>
	);
}
