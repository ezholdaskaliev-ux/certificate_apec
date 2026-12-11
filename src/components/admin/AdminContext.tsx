"use client";

import { createContext, useContext } from "react";

export interface Me {
	id: string;
	username: string;
	role: "superadmin" | "admin";
}

export const AdminContext = createContext<{ me: Me | null; setMe: (me: Me) => void }>({
	me: null,
	setMe: () => {},
});

export const useAdmin = () => useContext(AdminContext);
