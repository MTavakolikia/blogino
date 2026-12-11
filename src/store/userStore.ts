"use client";

import { User } from "@/types/user";
import { create } from "zustand";
import Cookies from "js-cookie";

interface UserStore {
    user: User | null;
    setUser: (user: User) => void;
    clearUser: () => void;
}

/**
 * Reads the cached profile without trusting it: a malformed or tampered value
 * must never crash the app at module load. The cookie is a display cache only —
 * authorization is always enforced by the server from the HttpOnly session.
 */
function readStoredUser(): User | null {
    if (typeof window === "undefined") return null;

    for (const raw of [sessionStorage.getItem("user"), Cookies.get("user")]) {
        if (!raw) continue;
        try {
            const parsed = JSON.parse(raw) as unknown;
            if (parsed && typeof parsed === "object" && "id" in parsed) {
                return parsed as User;
            }
        } catch {
            // Ignore corrupt cache; the server remains the source of truth.
        }
    }

    return null;
}

const useUserStore = create<UserStore>((set) => ({
    user: readStoredUser(),

    setUser: (user) => {
        set({ user });

        if (typeof window !== "undefined") {
            sessionStorage.setItem("user", JSON.stringify(user));
            Cookies.set("user", JSON.stringify(user), {
                expires: 7,
                sameSite: "strict",
                secure: window.location.protocol === "https:",
            });
        }
    },

    clearUser: () => {
        set({ user: null });

        if (typeof window !== "undefined") {
            sessionStorage.removeItem("user");
            Cookies.remove("user");
        }
    },
}));

export default useUserStore;
