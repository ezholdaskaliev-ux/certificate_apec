"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AdminContext, Me } from "@/components/admin/AdminContext";

const ROLE_LABEL: Record<Me["role"], string> = {
	superadmin: "Суперадминистратор",
	admin: "Сотрудник",
};

async function fetchMe(): Promise<Me | "unauthorized" | null> {
	try {
		const res = await fetch("/api/admin/me", { cache: "no-store" });
		if (res.status === 401) return "unauthorized";
		if (!res.ok) return null;
		return (await res.json()).me as Me;
	} catch {
		return null;
	}
}

export default function PanelLayout({ children }: { children: React.ReactNode }) {
	const router = useRouter();
	const pathname = usePathname();
	const [me, setMeState] = useState<Me | null>(null);

	const setMe = useCallback((next: Me) => setMeState(next), []);

	useEffect(() => {
		fetchMe().then((result) => {
			if (result === "unauthorized") router.replace("/dolly");
			else if (result) setMeState(result);
		});
	}, [router]);

	// Обычному сотруднику страница «Сотрудники» недоступна
	useEffect(() => {
		if (me && me.role !== "superadmin" && (pathname.startsWith("/dolly/users") || pathname.startsWith("/dolly/log"))) {
			router.replace("/dolly/dashboard");
		}
	}, [me, pathname, router]);

	const handleLogout = async () => {
		await fetch("/api/admin/logout", { method: "POST" }).catch(() => {});
		router.replace("/dolly");
	};

	const tabs = [
		{ href: "/dolly/dashboard", label: "Реестр" },
		...(me?.role === "superadmin"
			? [
					{ href: "/dolly/users", label: "Сотрудники" },
					{ href: "/dolly/log", label: "Журнал" },
				]
			: []),
		{ href: "/dolly/account", label: "Мой аккаунт" },
	];

	return (
		<AdminContext.Provider value={{ me, setMe }}>
			<div className="panel-bar">
				<div className="panel-bar-inner">
					<nav className="panel-tabs" aria-label="Разделы админки">
						{tabs.map((tab) => (
							<Link
								key={tab.href}
								href={tab.href}
								className="panel-tab"
								aria-current={pathname.startsWith(tab.href) ? "page" : undefined}
							>
								{tab.label}
							</Link>
						))}
					</nav>
					<div className="panel-user">
						{me && (
							<span className="panel-user-name">
								<strong>{me.username}</strong>
								<span>{ROLE_LABEL[me.role]}</span>
							</span>
						)}
						<button type="button" className="btn btn-ghost btn-sm" onClick={handleLogout}>
							Выйти
						</button>
					</div>
				</div>
			</div>
			{children}
		</AdminContext.Provider>
	);
}
