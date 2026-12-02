/*
 * Light and dark. The choice is kept per account: on this device under the account's own key
 * (so people sharing a phone never change each other's), and in the account's own settings so
 * it follows the person to other devices. Whichever was chosen last wins. Signed-out pages
 * have a separate choice of their own; with no choice at all the device's setting is followed.
 */
export type ThemePref = { theme: "light" | "dark"; at: number };
export type UserTheme = { key: string; pref: ThemePref | null };

/** A stored choice, or null if it is missing or not one we wrote. */
export function parseTheme(v: unknown): ThemePref | null {
  const p = v as Partial<ThemePref> | null | undefined;
  return (p?.theme === "light" || p?.theme === "dark") && Number.isFinite(p.at) ? { theme: p.theme, at: Number(p.at) } : null;
}

export type ThemeApi = {
  /** Signed in: whose choice applies, and what their account remembers. */
  sync(key: string, pref: ThemePref | null): void;
  apply(): void;
  /** Switches; returns the new choice, and whose it is ("guest" when signed out). */
  toggle(): { scope: string; pref: ThemePref };
  signedOut(): void;
};
declare global {
  interface Window {
    hsTheme?: ThemeApi;
  }
}

/** Runs in the page's head before anything is painted, so the wrong theme is never seen. */
export const themeBoot = String.raw`(function boot() {
    const root = document.documentElement;
    const system = matchMedia("(prefers-color-scheme: light)");
    const USER = "hs-theme-user";
    const memory = {}; // when the browser blocks storage
    const get = (k) => {
        try {
            return localStorage.getItem(k) ?? memory[k] ?? null;
        }
        catch {
            return memory[k] ?? null;
        }
    };
    const put = (k, v) => {
        if (v === null)
            delete memory[k];
        else
            memory[k] = v;
        try {
            if (v === null)
                localStorage.removeItem(k);
            else
                localStorage.setItem(k, v);
        }
        catch { }
    };
    const scope = () => (/^\/(login|signup|set-password)?\/?$/.test(location.pathname) ? "guest" : get(USER) || "guest");
    const read = (k) => {
        try {
            const v = JSON.parse(get("hs-theme:" + k) || "null");
            return v && (v.theme === "light" || v.theme === "dark") ? v : null;
        }
        catch {
            return null;
        }
    };
    let bar = document.querySelector("meta[name=theme-color]");
    const apply = () => {
        const theme = read(scope())?.theme ?? (system.matches ? "light" : "dark");
        root.dataset.theme = theme;
        if (!bar) {
            bar = document.createElement("meta");
            bar.name = "theme-color";
            document.head.appendChild(bar);
        }
        bar.content = theme === "light" ? "#f6f1e6" : "#0b1320";
    };
    window.hsTheme = {
        apply,
        sync(key, pref) {
            put(USER, key);
            const here = read(key);
            if (pref && (!here || pref.at > here.at))
                put("hs-theme:" + key, JSON.stringify(pref));
            apply();
        },
        toggle() {
            const pref = { theme: root.dataset.theme === "light" ? "dark" : "light", at: Date.now() };
            const s = scope();
            put("hs-theme:" + s, JSON.stringify(pref));
            apply();
            return { scope: s, pref };
        },
        signedOut: () => put(USER, null),
    };
    system.addEventListener("change", apply);
    addEventListener("storage", (e) => (!e.key || e.key.startsWith("hs-theme")) && apply()); // other tabs
    apply();
})()`;
