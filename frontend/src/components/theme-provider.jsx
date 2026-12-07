import * as React from "react";

const ThemeContext = React.createContext(undefined);

function getSystemTheme() {
    if (typeof window === "undefined")
        return "light";
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function createThemeStore(storageKey, defaultTheme) {
    const listeners = new Set();
    let current = null;

    const read = () => {
        if (current !== null)
            return current;
        if (typeof window === "undefined")
            return defaultTheme;
        try {
            const stored = window.localStorage.getItem(storageKey);
            if (stored === "light" || stored === "dark" || stored === "system") {
                current = stored;
                return stored;
            }
        }
        catch {
            // Ignore storage access errors in restricted contexts.
        }
        return defaultTheme;
    };

    const subscribe = (listener) => {
        listeners.add(listener);
        const onStorage = (event) => {
            if (event.key !== storageKey)
                return;
            current = null;
            listener();
        };
        const mq = window.matchMedia("(prefers-color-scheme: dark)");
        const onMedia = () => listener();
        window.addEventListener("storage", onStorage);
        mq.addEventListener("change", onMedia);
        return () => {
            listeners.delete(listener);
            window.removeEventListener("storage", onStorage);
            mq.removeEventListener("change", onMedia);
        };
    };

    const set = (next) => {
        const value = typeof next === "function" ? next(read()) : next;
        current = value;
        try {
            window.localStorage.setItem(storageKey, value);
        }
        catch {
            // Ignore storage access errors in restricted contexts.
        }
        listeners.forEach((listener) => listener());
    };

    return { read, subscribe, set };
}

function useTheme() {
    const ctx = React.useContext(ThemeContext);
    if (!ctx) {
        return {
            theme: "light",
            resolvedTheme: "light",
            setTheme: () => { },
        };
    }
    return ctx;
}

function ThemeProvider({ children, attribute = "class", defaultTheme = "light", enableSystem = true, disableTransitionOnChange = false, storageKey = "theme", }) {
    const store = React.useMemo(() => createThemeStore(storageKey, defaultTheme), [storageKey, defaultTheme]);

    const subscribeWithSystem = React.useCallback((cb) => store.subscribe(cb), [store]);

    const theme = React.useSyncExternalStore(subscribeWithSystem, store.read, () => defaultTheme);

    const systemTheme = React.useSyncExternalStore(subscribeWithSystem, getSystemTheme, () => "light");

    const resolvedTheme = theme === "system" && enableSystem ? systemTheme : theme === "dark" ? "dark" : "light";

    React.useEffect(() => {
        const root = document.documentElement;
        let cleanup;

        if (disableTransitionOnChange) {
            const style = document.createElement("style");
            style.appendChild(document.createTextNode("*,*::before,*::after{-webkit-transition:none!important;-moz-transition:none!important;-o-transition:none!important;-ms-transition:none!important;transition:none!important}"));
            document.head.appendChild(style);
            cleanup = () => {
                window.getComputedStyle(document.body);
                window.setTimeout(() => {
                    style.remove();
                }, 1);
            };
        }

        if (attribute === "class") {
            root.classList.remove("light", "dark");
            root.classList.add(resolvedTheme);
        }
        else {
            root.setAttribute(attribute, resolvedTheme);
        }
        root.style.colorScheme = resolvedTheme;

        cleanup?.();
    }, [attribute, disableTransitionOnChange, resolvedTheme]);

    const value = React.useMemo(() => ({
        theme,
        resolvedTheme,
        setTheme: store.set,
    }), [theme, resolvedTheme, store]);

    return (<ThemeContext.Provider value={value}>
      <ThemeHotkey />
      {children}
    </ThemeContext.Provider>);
}

function isTypingTarget(target) {
    if (!(target instanceof HTMLElement)) {
        return false;
    }

    return (target.isContentEditable ||
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.tagName === "SELECT");
}

function ThemeHotkey() {
    const { resolvedTheme, setTheme } = useTheme();

    React.useEffect(() => {
        function onKeyDown(event) {
            if (event.defaultPrevented || event.repeat) {
                return;
            }

            if (event.metaKey || event.ctrlKey || event.altKey) {
                return;
            }

            if (typeof event.key !== "string" || event.key.toLowerCase() !== "d") {
                return;
            }

            if (isTypingTarget(event.target)) {
                return;
            }

            setTheme(resolvedTheme === "dark" ? "light" : "dark");
        }

        window.addEventListener("keydown", onKeyDown);

        return () => {
            window.removeEventListener("keydown", onKeyDown);
        };
    }, [resolvedTheme, setTheme]);

    return null;
}

export { ThemeProvider, useTheme };
