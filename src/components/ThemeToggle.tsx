"use client";

import React, { useCallback, useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";

function subscribeTheme(callback: () => void) {
  window.addEventListener("psbte-theme-change", callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener("psbte-theme-change", callback);
    window.removeEventListener("storage", callback);
  };
}

function getThemeSnapshot(): "light" | "dark" {
  return document.documentElement.classList.contains("dark")
    ? "dark"
    : "light";
}

function getServerThemeSnapshot(): "light" | "dark" {
  return "light";
}

export function ThemeToggle({ size = "md" }: { size?: "sm" | "md" }) {
  const theme = useSyncExternalStore(
    subscribeTheme,
    getThemeSnapshot,
    getServerThemeSnapshot
  );

  const toggleTheme = useCallback(() => {
    const nextIsDark = !document.documentElement.classList.contains("dark");
    document.documentElement.classList.toggle("dark", nextIsDark);
    try {
      localStorage.setItem("psbte-theme", nextIsDark ? "dark" : "light");
    } catch {
      // Ignore storage failures
    }
    window.dispatchEvent(new Event("psbte-theme-change"));
  }, []);

  const sizeClass = size === "sm" ? "h-8 w-8" : "h-9 w-9";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={
        theme === "dark" ? "Switch to light theme" : "Switch to dark theme"
      }
      title={
        theme === "dark" ? "Switch to light theme" : "Switch to dark theme"
      }
      className={`${sizeClass} text-[var(--ink-muted)] hover:text-[var(--ink)] bg-[var(--surface-paper)] border border-[var(--rule)] rounded-md hover:bg-[var(--surface-subtle)] flex items-center justify-center cursor-pointer transition-colors shrink-0`}
    >
      {theme === "dark" ? (
        <Sun className="w-4 h-4" />
      ) : (
        <Moon className="w-4 h-4" />
      )}
    </button>
  );
}
