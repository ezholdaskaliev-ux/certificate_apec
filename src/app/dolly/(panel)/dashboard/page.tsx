"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useAdmin, Me } from "@/components/admin/AdminContext";
import { AdminItem, FolderItem, groupFolders, plural } from "@/components/admin/folders";
import MoveDialog, { FolderIcon, InboxIcon, StackIcon } from "@/components/admin/MoveDialog";

interface Certificate {
	id: string;
	fullName: string;
	certNumber: string;
	issueDate: string;
	maskedIIN: string;
	createdAt?: string;
	folderId: string | null;
}

/** Что открыто слева: все сертификаты, общая папка (только суперадмин) или конкретная папка */
type View = "all" | "root" | string;

const PAGE_SIZE = 100;

function formatDate(value?: string) {
	if (!value) return "—";
	const date = new Date(value);
	if (Number.isNaN(date.getTime())) return value;
	return date.toLocaleDateString("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });
}

/** Свежие даты выдачи сверху, старые внизу; при одинаковой дате — недавно добавленные выше */
function byIssueDateDesc(a: Certificate, b: Certificate) {
	const byIssue = Date.parse(b.issueDate) - Date.parse(a.issueDate);
	if (byIssue) return byIssue;
	return Date.parse(b.createdAt ?? "") - Date.parse(a.createdAt ?? "") || 0;
}

function todayISO() {
	const d = new Date();
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

async function api<T>(url: string, init?: RequestInit): Promise<{ ok: true; data: T } | { ok: false; status: number; error: string }> {
	try {
		const res = await fetch(url, {
			...init,
			headers: init?.body ? { "Content-Type": "application/json" } : undefined,
			cache: "no-store",
		});
		const data = await res.json().catch(() => ({}));
		if (!res.ok) return { ok: false, status: res.status, error: data.error || "Не удалось выполнить действие." };
		return { ok: true, data };
	} catch {
		return { ok: false, status: 0, error: "Нет соединения с сервером." };
	}
}

interface Registry {
	me: Me;
	admins: AdminItem[];
	folders: FolderItem[];
	certificates: Certificate[];
}

export default function RegistryPage() {
	const router = useRouter();
	const { setMe } = useAdmin();

	const [me, setLocalMe] = useState<Me | null>(null);
	const [certs, setCerts] = useState<Certificate[]>([]);
	const [folders, setFolders] = useState<FolderItem[]>([]);
	const [admins, setAdmins] = useState<AdminItem[]>([]);
	const [loading, setLoading] = useState(true);
	const [listError, setListError] = useState("");

	const [view, setView] = useState<View>("all");
	const [query, setQuery] = useState("");
	const [visible, setVisible] = useState(PAGE_SIZE);
	const [selected, setSelected] = useState<Set<string>>(new Set());
	const [highlightId, setHighlightId] = useState<string | null>(null);

	// Удаление сертификата
	const [confirmId, setConfirmId] = useState<string | null>(null);
	const [deletingId, setDeletingId] = useState<string | null>(null);

	// Перемещение
	const [moveIds, setMoveIds] = useState<string[] | null>(null);
	const [moveBusy, setMoveBusy] = useState(false);
	const [moveError, setMoveError] = useState("");
	const [notice, setNotice] = useState("");

	// Папки
	const [creatingFolder, setCreatingFolder] = useState(false);
	const [newFolderName, setNewFolderName] = useState("");
	const [folderError, setFolderError] = useState("");
	const [renaming, setRenaming] = useState(false);
	const [renameValue, setRenameValue] = useState("");
	const [confirmFolderDelete, setConfirmFolderDelete] = useState(false);
	const [folderBusy, setFolderBusy] = useState(false);

	// Форма добавления
	const [iin, setIIN] = useState("");
	const [fullName, setFullName] = useState("");
	const [certNumber, setCertNumber] = useState("");
	const [issueDate, setIssueDate] = useState("");
	const [addFolder, setAddFolder] = useState<string | undefined>(undefined);
	const [submitting, setSubmitting] = useState(false);
	const [formError, setFormError] = useState("");
	const [formSuccess, setFormSuccess] = useState("");

	const unauthorized = useCallback(() => router.replace("/dolly"), [router]);

	const load = useCallback(() => {
		api<Registry>("/api/admin/list").then((result) => {
			setLoading(false);
			if (!result.ok) {
				if (result.status === 401) return unauthorized();
				return setListError(result.error);
			}
			setListError("");
			setLocalMe(result.data.me);
			setMe(result.data.me);
			setAdmins(result.data.admins);
			setFolders(result.data.folders);
			setCerts([...result.data.certificates].sort(byIssueDateDesc));
		});
	}, [unauthorized, setMe]);

	useEffect(() => {
		load();
	}, [load]);

	const reload = () => {
		setLoading(true);
		setListError("");
		load();
	};

	// ---------- Производные данные ----------

	const folderById = useMemo(() => new Map(folders.map((f) => [f.id, f])), [folders]);
	const adminName = useMemo(() => new Map(admins.map((a) => [a.id, a.username])), [admins]);
	const groups = useMemo(() => (me ? groupFolders(folders, admins, me.id) : []), [folders, admins, me]);
	// Суперадмин видит общую папку и папки всех; сотрудник — только свои папки
	const isSuper = me?.role === "superadmin";
	const myFolders = groups[0]?.folders ?? [];

	const counts = useMemo(() => {
		const map = new Map<string | null, number>();
		for (const c of certs) map.set(c.folderId, (map.get(c.folderId) ?? 0) + 1);
		return map;
	}, [certs]);

	// Если открытую папку удалили — возвращаемся ко всем сертификатам
	const activeView: View =
		(view === "root" && !isSuper) || (view !== "all" && view !== "root" && !folderById.has(view)) ? "all" : view;
	const activeFolder = activeView !== "all" && activeView !== "root" ? folderById.get(activeView) ?? null : null;
	const canEditFolder = Boolean(activeFolder && me && (me.role === "superadmin" || activeFolder.ownerId === me.id));

	const filtered = useMemo(() => {
		const inView =
			activeView === "all"
				? certs
				: activeView === "root"
					? certs.filter((c) => c.folderId === null)
					: certs.filter((c) => c.folderId === activeView);
		const q = query.trim().toLowerCase();
		if (!q) return inView;
		return inView.filter(
			(c) => c.fullName.toLowerCase().includes(q) || c.certNumber.toLowerCase().includes(q) || c.maskedIIN.includes(q)
		);
	}, [certs, activeView, query]);

	const shown = filtered.slice(0, visible);
	const allShownSelected = shown.length > 0 && shown.every((c) => selected.has(c.id));

	const folderLabel = (folderId: string | null) => {
		if (!folderId) return { name: "Общая папка", owner: null as string | null };
		const folder = folderById.get(folderId);
		if (!folder) return { name: "—", owner: null };
		return { name: folder.name, owner: folder.ownerId === me?.id ? null : adminName.get(folder.ownerId) ?? null };
	};

	const viewTitle =
		activeView === "all"
			? isSuper
				? "Все сертификаты"
				: "Все мои сертификаты"
			: activeView === "root"
				? "Общая папка"
				: activeFolder?.name ?? "";
	const viewOwner = activeFolder && activeFolder.ownerId !== me?.id ? adminName.get(activeFolder.ownerId) : null;

	// Сотруднику общая папка недоступна: по умолчанию кладём в открытую или первую свою папку
	const effectiveAddFolder = addFolder ?? (activeFolder ? activeFolder.id : isSuper ? "" : myFolders[0]?.id ?? "");
	const cannotAdd = !isSuper && !effectiveAddFolder;

	// ---------- Действия ----------

	const openView = (next: View) => {
		setView(next);
		setVisible(PAGE_SIZE);
		setSelected(new Set());
		setConfirmId(null);
		setRenaming(false);
		setConfirmFolderDelete(false);
		setFolderError("");
		setAddFolder(undefined);
		setNotice("");
	};

	const toggleSelected = (id: string) =>
		setSelected((prev) => {
			const next = new Set(prev);
			if (next.has(id)) next.delete(id);
			else next.add(id);
			return next;
		});

	const toggleAllShown = () =>
		setSelected((prev) => {
			const next = new Set(prev);
			if (allShownSelected) shown.forEach((c) => next.delete(c.id));
			else shown.forEach((c) => next.add(c.id));
			return next;
		});

	const openMove = (ids: string[]) => {
		setMoveError("");
		setMoveIds(ids);
	};

	const handleMove = async (folderId: string | null) => {
		if (!moveIds) return;
		setMoveBusy(true);
		setMoveError("");
		const result = await api<{ moved: number }>("/api/admin/move", {
			method: "POST",
			body: JSON.stringify({ ids: moveIds, folderId }),
		});
		setMoveBusy(false);
		if (!result.ok) {
			if (result.status === 401) return unauthorized();
			return setMoveError(result.error);
		}
		const ids = new Set(moveIds);
		setCerts((prev) => prev.map((c) => (ids.has(c.id) ? { ...c, folderId } : c)));
		setSelected(new Set());
		const target = folderLabel(folderId);
		setNotice(
			`${ids.size === 1 ? "Сертификат перемещён" : `Перемещено: ${ids.size}`} → ${
				folderId ? `«${target.name}»${target.owner ? ` (${target.owner})` : ""}` : "«Общая папка»"
			}`
		);
		setMoveIds(null);
	};

	const handleDelete = async (id: string) => {
		setDeletingId(id);
		const result = await api(`/api/admin/delete/${id}`, { method: "DELETE" });
		setDeletingId(null);
		setConfirmId(null);
		if (!result.ok) {
			if (result.status === 401) return unauthorized();
			return setListError(result.error);
		}
		setCerts((prev) => prev.filter((c) => c.id !== id));
		setSelected((prev) => {
			const next = new Set(prev);
			next.delete(id);
			return next;
		});
	};

	const handleCreateFolder = async (e: React.FormEvent) => {
		e.preventDefault();
		const name = newFolderName.trim();
		if (!name) return setCreatingFolder(false);
		setFolderBusy(true);
		const result = await api<{ folder: FolderItem }>("/api/admin/folders", {
			method: "POST",
			body: JSON.stringify({ name }),
		});
		setFolderBusy(false);
		if (!result.ok) {
			if (result.status === 401) return unauthorized();
			return setFolderError(result.error);
		}
		setFolders((prev) => [...prev, result.data.folder]);
		setCreatingFolder(false);
		setNewFolderName("");
		setFolderError("");
		// Не переключаемся на новую папку, чтобы не сбросить отмеченные строки:
		// обычно папку создают как раз для того, чтобы переместить в неё выбранное
		setNotice(`Папка «${result.data.folder.name}» создана.`);
	};

	const handleRenameFolder = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!activeFolder) return;
		const name = renameValue.trim();
		if (!name || name === activeFolder.name) return setRenaming(false);
		setFolderBusy(true);
		const result = await api<{ folder: FolderItem }>(`/api/admin/folders/${activeFolder.id}`, {
			method: "PATCH",
			body: JSON.stringify({ name }),
		});
		setFolderBusy(false);
		if (!result.ok) {
			if (result.status === 401) return unauthorized();
			return setFolderError(result.error);
		}
		setFolders((prev) => prev.map((f) => (f.id === activeFolder.id ? { ...f, name: result.data.folder.name } : f)));
		setRenaming(false);
		setFolderError("");
	};

	const handleDeleteFolder = async () => {
		if (!activeFolder) return;
		setFolderBusy(true);
		const result = await api<{ movedToRoot: number }>(`/api/admin/folders/${activeFolder.id}`, { method: "DELETE" });
		setFolderBusy(false);
		if (!result.ok) {
			if (result.status === 401) return unauthorized();
			return setFolderError(result.error);
		}
		const removedId = activeFolder.id;
		setCerts((prev) => prev.map((c) => (c.folderId === removedId ? { ...c, folderId: null } : c)));
		setFolders((prev) => prev.filter((f) => f.id !== removedId));
		openView(isSuper ? "root" : "all");
		setNotice(
			isSuper
				? `Папка «${activeFolder.name}» удалена. Сертификаты из неё теперь в общей папке.`
				: `Папка «${activeFolder.name}» удалена. Сертификаты из неё переданы в общую папку суперадминистратору.`
		);
	};

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		setFormError("");
		setFormSuccess("");
		if (iin.length !== 12) return setFormError("ИИН должен содержать 12 цифр.");
		if (!fullName.trim()) return setFormError("Укажите ФИО владельца.");
		if (!certNumber.trim()) return setFormError("Укажите номер сертификата.");
		if (!issueDate) return setFormError("Укажите дату выдачи.");
		if (cannotAdd) return setFormError("Сначала создайте папку кнопкой + слева.");

		setSubmitting(true);
		const result = await api<{ certificate: Certificate }>("/api/admin/add", {
			method: "POST",
			body: JSON.stringify({ iin, fullName, certNumber, issueDate, folderId: effectiveAddFolder || null }),
		});
		setSubmitting(false);
		if (!result.ok) {
			if (result.status === 401) return unauthorized();
			return setFormError(result.error);
		}

		const added = result.data.certificate;
		setCerts((prev) => [added, ...prev].sort(byIssueDateDesc));
		// Запись встаёт на место по дате выдачи; если со старой датой она ушла ниже
		// «Показать ещё», раскрываем список до неё, чтобы подсветка была видна
		const inView = [added, ...certs]
			.filter((c) => activeView === "all" || c.folderId === (activeView === "root" ? null : activeView))
			.sort(byIssueDateDesc);
		const position = inView.findIndex((c) => c.id === added.id);
		if (position >= visible) setVisible(Math.ceil((position + 1) / PAGE_SIZE) * PAGE_SIZE);
		setHighlightId(added.id);
		setQuery("");
		const where = folderLabel(added.folderId);
		setFormSuccess(`Сертификат № ${added.certNumber} (${added.fullName}) добавлен в «${where.name}».`);
		setIIN("");
		setFullName("");
		setCertNumber("");
		setIssueDate("");
		document.getElementById("cert-iin")?.focus();
	};

	// ---------- Разметка ----------

	const moveCurrentFolder = (() => {
		if (!moveIds) return undefined;
		const folderIds = new Set(certs.filter((c) => moveIds.includes(c.id)).map((c) => c.folderId));
		return folderIds.size === 1 ? [...folderIds][0] : undefined;
	})();
	const moveSubject =
		moveIds?.length === 1 ? certs.find((c) => c.id === moveIds[0])?.fullName : undefined;

	const navItem = (target: View, label: string, icon: React.ReactNode, count: number) => (
		<li key={target}>
			<button
				type="button"
				className="nav-item"
				aria-current={activeView === target ? "true" : undefined}
				onClick={() => openView(target)}
			>
				<span className="nav-item-icon">{icon}</span>
				<span className="nav-item-name">{label}</span>
				<span className="nav-item-count">{count}</span>
			</button>
		</li>
	);

	return (
		<div className="registry">
			<aside className="folders" aria-label="Папки">
				<ul className="nav-list">
					{navItem("all", isSuper ? "Все сертификаты" : "Все мои сертификаты", <StackIcon />, certs.length)}
					{isSuper && navItem("root", "Общая папка", <InboxIcon />, counts.get(null) ?? 0)}
				</ul>

				{groups.map((group, index) => (
					<section key={group.key} className="folder-group-wrap">
						{index === 1 && <p className="folders-divider">Папки других сотрудников</p>}
					<section className="folder-group">
						<div className="folder-group-head">
							<h2 className={group.mine ? "folder-group-title is-mine" : "folder-group-title"}>
								{group.mine ? (
									"Мои папки"
								) : (
									<>
										<span className="owner-badge" aria-hidden="true">{group.title.slice(0, 1).toUpperCase()}</span>
										{group.title}
									</>
								)}
							</h2>
							{group.mine && !creatingFolder && (
								<button
									type="button"
									className="icon-btn"
									onClick={() => {
										setCreatingFolder(true);
										setFolderError("");
									}}
									aria-label="Создать папку"
									title="Создать папку"
								>
									<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
										<path d="M10 4v12M4 10h12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
									</svg>
								</button>
							)}
						</div>

						{group.mine && creatingFolder && (
							<form className="folder-create" onSubmit={handleCreateFolder}>
								<input
									className="input input-sm"
									placeholder="Например, Группа 12"
									aria-label="Название новой папки"
									value={newFolderName}
									maxLength={80}
									autoFocus
									disabled={folderBusy}
									onChange={(e) => setNewFolderName(e.target.value)}
									onKeyDown={(e) => {
										if (e.key === "Escape") {
											setCreatingFolder(false);
											setNewFolderName("");
											setFolderError("");
										}
									}}
								/>
								<button type="submit" className="btn btn-primary btn-sm" disabled={folderBusy}>
									Создать
								</button>
							</form>
						)}

						{group.folders.length > 0 ? (
							<ul className="nav-list">
								{group.folders.map((f) => navItem(f.id, f.name, <FolderIcon />, counts.get(f.id) ?? 0))}
							</ul>
						) : (
							group.mine && !creatingFolder && <p className="folder-empty">Папок пока нет. Нажмите +, чтобы создать.</p>
						)}
					</section>
					</section>
				))}

				{folderError && !activeFolder && <div className="notice notice-error" role="alert">{folderError}</div>}
			</aside>

			<div className="registry-main">
				<section className="panel" aria-labelledby="add-title">
					<h2 id="add-title" className="panel-title">Новый сертификат</h2>

					<form className="add-form" onSubmit={handleSubmit} noValidate>
						<div className="field">
							<label className="field-label" htmlFor="cert-iin">ИИН владельца</label>
							<input
								id="cert-iin"
								className="input input-digits"
								type="text"
								inputMode="numeric"
								autoComplete="off"
								placeholder="12 цифр"
								value={iin}
								onChange={(e) => setIIN(e.target.value.replace(/\D/g, "").slice(0, 12))}
								disabled={submitting}
								maxLength={12}
							/>
							<span className="field-hint">{iin.length} из 12</span>
						</div>

						<div className="field field-wide">
							<label className="field-label" htmlFor="cert-fullname">ФИО</label>
							<input
								id="cert-fullname"
								className="input"
								type="text"
								autoComplete="off"
								placeholder="Фамилия Имя Отчество"
								value={fullName}
								onChange={(e) => setFullName(e.target.value)}
								disabled={submitting}
								maxLength={300}
							/>
						</div>

						<div className="field">
							<label className="field-label" htmlFor="cert-number">Номер сертификата</label>
							<input
								id="cert-number"
								className="input"
								type="text"
								autoComplete="off"
								placeholder="2026-0145"
								value={certNumber}
								onChange={(e) => setCertNumber(e.target.value)}
								disabled={submitting}
								maxLength={100}
							/>
						</div>

						<div className="field">
							<label className="field-label" htmlFor="cert-date">Дата выдачи</label>
							<input
								id="cert-date"
								className="input"
								type="date"
								min="1990-01-01"
								max={todayISO()}
								value={issueDate}
								onChange={(e) => setIssueDate(e.target.value)}
								disabled={submitting}
							/>
						</div>

						<div className="field">
							<label className="field-label" htmlFor="cert-folder">Папка</label>
							<select
								id="cert-folder"
								className="input select"
								value={effectiveAddFolder}
								onChange={(e) => setAddFolder(e.target.value)}
								disabled={submitting}
							>
								{isSuper && <option value="">Общая папка</option>}
								{cannotAdd && <option value="">Сначала создайте папку</option>}
								{groups.map((g) =>
									g.folders.length ? (
										<optgroup key={g.key} label={g.mine ? "Мои папки" : `Папки сотрудника ${g.title}`}>
											{g.folders.map((f) => (
												<option key={f.id} value={f.id}>{f.name}</option>
											))}
										</optgroup>
									) : null
								)}
							</select>
						</div>

						<div className="add-actions">
							<button type="submit" className="btn btn-primary" disabled={submitting}>
								{submitting ? <><span className="spinner" aria-hidden="true" />Добавляем…</> : "Добавить в реестр"}
							</button>
						</div>
					</form>

					<div aria-live="polite">
						{formError && <div className="notice notice-error" role="alert">{formError}</div>}
						{formSuccess && <div className="notice notice-success" role="status">{formSuccess}</div>}
					</div>
				</section>

				<section className="panel panel-table" aria-labelledby="list-title">
					<div className="table-head">
						<div className="table-head-title">
							{renaming && activeFolder ? (
								<form className="folder-rename" onSubmit={handleRenameFolder}>
									<input
										className="input"
										aria-label="Новое название папки"
										value={renameValue}
										maxLength={80}
										autoFocus
										disabled={folderBusy}
										onChange={(e) => setRenameValue(e.target.value)}
										onKeyDown={(e) => e.key === "Escape" && setRenaming(false)}
									/>
									<button type="submit" className="btn btn-primary btn-sm" disabled={folderBusy}>Сохранить</button>
									<button type="button" className="btn btn-ghost btn-sm" onClick={() => setRenaming(false)} disabled={folderBusy}>
										Отмена
									</button>
								</form>
							) : (
								<>
									<h2 id="list-title" className="panel-title">{viewTitle}</h2>
									<p className="table-head-sub">
										{viewOwner
											? `Папка сотрудника ${viewOwner}`
											: activeFolder
												? "Ваша папка"
												: activeView === "root"
													? "Сертификаты без папки — видны только суперадминистратору"
													: isSuper
														? "Все записи реестра"
														: "Сертификаты из всех ваших папок"}
										{" — "}
										{filtered.length} {plural(filtered.length, "запись", "записи", "записей")}
									</p>
								</>
							)}
						</div>

						{canEditFolder && !renaming && (
							<div className="table-head-actions">
								{confirmFolderDelete ? (
									<span className="confirm">
										<span className="confirm-text">
											{isSuper
												? "Удалить папку? Сертификаты перейдут в общую папку."
												: "Удалить папку? Сертификаты из неё уйдут в общую папку, и вы перестанете их видеть."}
										</span>
										<button type="button" className="btn btn-danger btn-sm" onClick={handleDeleteFolder} disabled={folderBusy}>
											{folderBusy ? "Удаляем…" : "Удалить папку"}
										</button>
										<button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirmFolderDelete(false)} disabled={folderBusy}>
											Отмена
										</button>
									</span>
								) : (
									<>
										<button
											type="button"
											className="btn btn-ghost btn-sm"
											onClick={() => {
												setRenameValue(activeFolder?.name ?? "");
												setRenaming(true);
												setFolderError("");
											}}
										>
											Переименовать
										</button>
										<button type="button" className="btn btn-ghost btn-sm btn-ghost-danger" onClick={() => setConfirmFolderDelete(true)}>
											Удалить папку
										</button>
									</>
								)}
							</div>
						)}
					</div>

					{folderError && activeFolder && <div className="notice notice-error table-notice" role="alert">{folderError}</div>}

					<div className="table-toolbar">
						{selected.size > 0 ? (
							<div className="bulk-bar" role="region" aria-label="Действия с выбранными">
								<span className="bulk-count">
									Выбрано: {selected.size}
								</span>
								<button type="button" className="btn btn-primary btn-sm" onClick={() => openMove([...selected])}>
									Переместить выбранные
								</button>
								<button type="button" className="btn btn-ghost btn-sm" onClick={() => setSelected(new Set())}>
									Снять выделение
								</button>
							</div>
						) : (
							<span className="toolbar-hint">Отметьте строки, чтобы переместить несколько сертификатов сразу</span>
						)}
						<div className="search">
							<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
								<circle cx="9" cy="9" r="6" fill="none" stroke="currentColor" strokeWidth="1.8" />
								<path d="M13.5 13.5L17 17" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
							</svg>
							<input
								type="search"
								className="input search-input"
								placeholder="ФИО, номер или цифры ИИН"
								aria-label="Поиск в открытой папке"
								value={query}
								onChange={(e) => {
									setQuery(e.target.value);
									setVisible(PAGE_SIZE);
								}}
							/>
						</div>
					</div>

					<div aria-live="polite">
						{notice && (
							<div className="notice notice-success table-notice" role="status">
								{notice}
							</div>
						)}
					</div>

					{listError && (
						<div className="notice notice-error table-notice" role="alert">
							{listError}{" "}
							<button type="button" className="link-btn" onClick={reload}>Обновить</button>
						</div>
					)}

					{loading ? (
						<div className="empty">Загружаем реестр…</div>
					) : filtered.length === 0 ? (
						<div className="empty">
							{query ? (
								<>
									<p className="empty-title">Ничего не найдено</p>
									<p>По запросу «{query}» в разделе «{viewTitle}» записей нет.</p>
								</>
							) : activeFolder ? (
								<>
									<p className="empty-title">Папка пуста</p>
									<p>Добавьте сертификат через форму выше или переместите сюда существующие.</p>
								</>
							) : (
								<>
									<p className="empty-title">
										{activeView === "root"
											? "Все сертификаты разложены по папкам"
											: isSuper
												? "Реестр пуст"
												: "У вас пока нет сертификатов"}
									</p>
									{activeView === "all" && (
										<p>
											{cannotAdd
												? "Создайте свою первую папку кнопкой + слева, затем добавьте сертификат."
												: "Добавьте первый сертификат через форму выше."}
										</p>
									)}
								</>
							)}
						</div>
					) : (
						<>
							<div className="table-wrap">
								<table className="table">
									<thead>
										<tr>
											<th scope="col" className="cell-check">
												<input
													type="checkbox"
													className="checkbox"
													checked={allShownSelected}
													onChange={toggleAllShown}
													aria-label="Выбрать все на странице"
												/>
											</th>
											<th scope="col">ФИО</th>
											<th scope="col">№ сертификата</th>
											<th scope="col">ИИН</th>
											<th scope="col">Дата выдачи</th>
											{activeView === "all" && <th scope="col">Папка</th>}
											<th scope="col"><span className="sr-only">Действия</span></th>
										</tr>
									</thead>
									<tbody>
										{shown.map((cert) => {
											const where = folderLabel(cert.folderId);
											const isSelected = selected.has(cert.id);
											return (
												<tr
													key={cert.id}
													className={[cert.id === highlightId ? "is-new" : "", isSelected ? "is-selected" : ""].join(" ").trim() || undefined}
												>
													<td className="cell-check">
														<input
															type="checkbox"
															className="checkbox"
															checked={isSelected}
															onChange={() => toggleSelected(cert.id)}
															aria-label={`Выбрать: ${cert.fullName}`}
														/>
													</td>
													<td className="cell-name">{cert.fullName}</td>
													<td className="cell-num">{cert.certNumber}</td>
													<td className="cell-iin">{cert.maskedIIN}</td>
													<td className="cell-date">{formatDate(cert.issueDate)}</td>
													{activeView === "all" && (
														<td className="cell-folder">
															<span className={cert.folderId ? "folder-chip" : "folder-chip is-root"}>{where.name}</span>
															{where.owner && <span className="folder-owner">{where.owner}</span>}
														</td>
													)}
													<td className="cell-actions">
														{confirmId === cert.id ? (
															<span className="confirm">
																<button
																	type="button"
																	className="btn btn-danger btn-sm"
																	onClick={() => handleDelete(cert.id)}
																	disabled={deletingId === cert.id}
																>
																	{deletingId === cert.id ? "Удаляем…" : "Удалить навсегда"}
																</button>
																<button
																	type="button"
																	className="btn btn-ghost btn-sm"
																	onClick={() => setConfirmId(null)}
																	disabled={deletingId === cert.id}
																>
																	Отмена
																</button>
															</span>
														) : (
															<span className="row-actions">
																<button
																	type="button"
																	className="btn btn-ghost btn-sm"
																	onClick={() => openMove([cert.id])}
																	aria-label={`Переместить сертификат № ${cert.certNumber}`}
																>
																	Переместить
																</button>
																<button
																	type="button"
																	className="btn btn-ghost btn-sm btn-ghost-danger"
																	onClick={() => setConfirmId(cert.id)}
																	aria-label={`Удалить сертификат № ${cert.certNumber}`}
																>
																	Удалить
																</button>
															</span>
														)}
													</td>
												</tr>
											);
										})}
									</tbody>
								</table>
							</div>
							<div className="table-foot">
								<span>Показано {shown.length} из {filtered.length}</span>
								{visible < filtered.length && (
									<button type="button" className="btn btn-ghost btn-sm" onClick={() => setVisible((v) => v + PAGE_SIZE)}>
										Показать ещё
									</button>
								)}
							</div>
						</>
					)}
				</section>
			</div>

			{moveIds && (
				<MoveDialog
					count={moveIds.length}
					subject={moveSubject}
					currentFolderId={moveCurrentFolder}
					groups={groups}
					counts={counts}
					allowRoot={isSuper}
					busy={moveBusy}
					error={moveError}
					onMove={handleMove}
					onClose={() => setMoveIds(null)}
				/>
			)}
		</div>
	);
}
