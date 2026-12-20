"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { MotionConfig } from "framer-motion";
import type { ThemeId, ThemeMode, UserPreferences } from "@/types/app";
import { defaultPreferences } from "@/lib/theme";

type ThemeContextValue = {
  preferences: UserPreferences;
  setTheme: (theme: ThemeId) => void;
  setMode: (mode: ThemeMode) => void;
  setLanguage: (language: "ar" | "en") => void;
  setAccent: (accent: string) => void;
  setChatWallpaper: (wallpaper: "plain" | "mist" | "petal") => void;
  setReduceMotion: (reduceMotion: boolean) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({
  children,
  initialPreferences,
}: {
  children: React.ReactNode;
  initialPreferences?: UserPreferences;
}) {
  const [preferences, setPreferences] = useState<UserPreferences>(initialPreferences ?? defaultPreferences);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = preferences.theme;
    root.dataset.mode = preferences.mode;
    if (preferences.settings.accent) {
      root.style.setProperty("--accent", preferences.settings.accent);
      root.style.setProperty("--accent-strong", `color-mix(in srgb, ${preferences.settings.accent} 78%, var(--ink))`);
      root.style.setProperty("--accent-soft", `color-mix(in srgb, ${preferences.settings.accent} 13%, var(--background))`);
    } else {
      root.style.removeProperty("--accent");
      root.style.removeProperty("--accent-strong");
      root.style.removeProperty("--accent-soft");
    }
    root.dataset.reduceMotion = preferences.settings.reduceMotion ? "true" : "false";
  }, [preferences]);

  const update = useCallback((next: Partial<UserPreferences>) => {
    setPreferences((current) => ({
      ...current,
      ...next,
      settings: { ...current.settings, ...(next.settings ?? {}) },
    }));
    void fetch("/api/preferences", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(next),
    }).catch(() => undefined);
  }, []);

  const value = useMemo<ThemeContextValue>(() => ({
    preferences,
    setTheme: (theme) => update({ theme }),
    setMode: (mode) => update({ mode }),
    setLanguage: (language) => update({ language }),
    setAccent: (accent) => update({ settings: { accent } }),
    setChatWallpaper: (chatWallpaper) => update({ settings: { chatWallpaper } }),
    setReduceMotion: (reduceMotion) => update({ settings: { reduceMotion } }),
  }), [preferences, update]);

  return <ThemeContext.Provider value={value}><MotionConfig reducedMotion={preferences.settings.reduceMotion ? "always" : "user"}>{children}</MotionConfig></ThemeContext.Provider>;
}

export function useTheme() {
  const value = useContext(ThemeContext);
  if (!value) throw new Error("useTheme must be used inside ThemeProvider");
  return value;
}
