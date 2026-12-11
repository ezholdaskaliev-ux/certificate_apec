export interface FolderItem {
	id: string;
	name: string;
	ownerId: string;
}

export interface AdminItem {
	id: string;
	username: string;
}

export interface FolderGroup {
	/** "mine" — мои папки, иначе id владельца */
	key: string;
	title: string;
	ownerName: string | null;
	mine: boolean;
	folders: FolderItem[];
}

/**
 * Группирует папки: сначала «Мои папки», затем папки каждого сотрудника по алфавиту.
 * Мои папки показываем всегда (даже пустой группой), чужие — только если они есть.
 */
export function groupFolders(folders: FolderItem[], admins: AdminItem[], meId: string): FolderGroup[] {
	const names = new Map(admins.map((a) => [a.id, a.username]));
	const byOwner = new Map<string, FolderItem[]>();
	for (const folder of folders) {
		const list = byOwner.get(folder.ownerId) ?? [];
		list.push(folder);
		byOwner.set(folder.ownerId, list);
	}
	const sortByName = (a: FolderItem, b: FolderItem) => a.name.localeCompare(b.name, "ru");

	const groups: FolderGroup[] = [
		{ key: "mine", title: "Мои папки", ownerName: null, mine: true, folders: (byOwner.get(meId) ?? []).sort(sortByName) },
	];

	const others = [...byOwner.keys()]
		.filter((id) => id !== meId)
		.map((id) => ({ id, name: names.get(id) ?? "удалённый сотрудник" }))
		.sort((a, b) => a.name.localeCompare(b.name, "ru"));

	for (const owner of others) {
		groups.push({
			key: owner.id,
			title: owner.name,
			ownerName: owner.name,
			mine: false,
			folders: (byOwner.get(owner.id) ?? []).sort(sortByName),
		});
	}
	return groups;
}

/** Русское склонение: plural(5, "запись", "записи", "записей") */
export function plural(n: number, one: string, few: string, many: string) {
	const mod10 = n % 10;
	const mod100 = n % 100;
	if (mod10 === 1 && mod100 !== 11) return one;
	if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
	return many;
}
