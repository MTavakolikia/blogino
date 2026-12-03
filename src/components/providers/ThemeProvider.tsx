"use client";

import * as React from "react";

export type Theme = "light" | "dark" | "system";
type ResolvedTheme = "light" | "dark";

interface ThemeContextValue {
    theme: Theme;
    resolvedTheme: ResolvedTheme;
    setTheme: (theme: Theme) => void;
}

const ThemeContext = React.createContext<ThemeContextValue>({
    theme: "light",
    resolvedTheme: "light",
    setTheme: () => {},
});

const STORAGE_KEY = "theme";
const COOKIE_KEY = "theme";
const COOKIE_MAX_AGE = 60 * 60 * 24 * 365; // 1 year

function getSystemTheme(): ResolvedTheme {
    if (typeof window === "undefined") return "light";
    return window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light";
}

/**
 * Light is Blogino's default experience: <html> without a class renders
 * light, so the provider always resolves the choice to an explicit class
 * ("system" is resolved through the OS media query).
 */
function applyThemeClass(resolved: ResolvedTheme) {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    root.classList.remove("light", "dark");
    root.classList.add(resolved);
}

function persistTheme(resolved: ResolvedTheme) {
    if (typeof document === "undefined") return;
    try {
        // The cookie stores the *resolved* theme so the server can render the
        // right class on <html> before first paint, whatever the user chose.
        document.cookie = `${COOKIE_KEY}=${resolved}; max-age=${COOKIE_MAX_AGE}; path=/`;
    } catch {
        // cookie unavailable (edge tracking protection) — localStorage still works
    }
}

function readStoredTheme(): Theme {
    if (typeof window === "undefined") return "light";
    try {
        const stored = window.localStorage.getItem(STORAGE_KEY);
        if (stored === "light" || stored === "dark" || stored === "system") {
            return stored;
        }
        // No localStorage choice — fall back to the server-rendered cookie so
        // a cleared storage doesn't silently flip the theme.
        const match = document.cookie.match(/(?:^|;\s*)theme=(light|dark)\b/);
        return match ? (match[1] as ResolvedTheme) : "light";
    } catch {
        return "light";
    }
}

/**
 * Theme provider without any <script> tag (React 19 warns about scripts
 * rendered by components). The initial class on <html> is rendered by the
 * server from the "theme" cookie, and the provider keeps it in sync —
 * so there is no flash of the wrong theme either.
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
    const [theme, setThemeState] = React.useState<Theme>("light");
    const [resolvedTheme, setResolvedTheme] =
        React.useState<ResolvedTheme>("light");
    const themeRef = React.useRef<Theme>(theme);
    themeRef.current = theme;

    React.useEffect(() => {
        const stored = readStoredTheme();
        setThemeState(stored);
        const resolved = stored === "system" ? getSystemTheme() : stored;
        applyThemeClass(resolved);
        setResolvedTheme(resolved);
        if (stored === "system") persistTheme(resolved);

        const media = window.matchMedia("(prefers-color-scheme: dark)");
        const onChange = (event: MediaQueryListEvent) => {
            if (themeRef.current !== "system") return;
            const next = event.matches ? "dark" : "light";
            setResolvedTheme(next);
            applyThemeClass(next);
            persistTheme(next);
        };
        media.addEventListener("change", onChange);
        return () => media.removeEventListener("change", onChange);
    }, []);

    const setTheme = React.useCallback((next: Theme) => {
        setThemeState(next);
        try {
            window.localStorage.setItem(STORAGE_KEY, next);
        } catch {
            // storage unavailable (private mode) — theme still applies for the session
        }
        const resolved = next === "system" ? getSystemTheme() : next;
        persistTheme(resolved);
        applyThemeClass(resolved);
        setResolvedTheme(resolved);
    }, []);

    const value = React.useMemo(
        () => ({ theme, resolvedTheme, setTheme }),
        [theme, resolvedTheme, setTheme],
    );

    return (
        <ThemeContext.Provider value={value}>
            {children}
        </ThemeContext.Provider>
    );
}

export function useTheme() {
    return React.useContext(ThemeContext);
}
