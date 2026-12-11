import { useState, useSyncExternalStore } from "react";

export type ThemePreference = "system" | "light" | "dark";

const darkModeQuery = "(prefers-color-scheme: dark)";

function subscribeToSystemTheme(notify: () => void) {
  const media = window.matchMedia(darkModeQuery);
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
}

function getSystemTheme() {
  return window.matchMedia(darkModeQuery).matches;
}

function getPreference(): ThemePreference {
  const preference = document.documentElement.dataset.theme;
  return preference === "light" || preference === "dark" ? preference : "system";
}

export function useTheme() {
  const [preference, setPreference] = useState(getPreference);
  const prefersDark = useSyncExternalStore(subscribeToSystemTheme, getSystemTheme);
  const isDark = preference === "system" ? prefersDark : preference === "dark";

  function setTheme(theme: ThemePreference) {
    const { dataset } = document.documentElement;
    if (theme === "system") {
      delete dataset.theme;
    } else {
      dataset.theme = theme;
    }
    setPreference(theme);

    try {
      localStorage.setItem("careertrack-theme", theme);
    } catch {
      // The selected theme still applies to the current page.
    }
  }

  return { preference, isDark, setTheme };
}
