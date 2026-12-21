"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
} from "lucide-react";

export type ToastType = "success" | "error" | "warning" | "info";

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastOptions {
  title?: string;
  duration?: number;
  action?: ToastAction;
  id?: string;
}

interface ToastItem {
  id: string;
  type: ToastType;
  title: string;
  message: string;
  duration: number;
  action?: ToastAction;
  createdAt: number;
}

interface ToastContextValue {
  push: (type: ToastType, message: string, options?: ToastOptions) => string;
  success: (message: string, options?: ToastOptions) => string;
  error: (message: string, options?: ToastOptions) => string;
  warning: (message: string, options?: ToastOptions) => string;
  info: (message: string, options?: ToastOptions) => string;
  dismiss: (id: string) => void;
  dismissAll: () => void;
}

const DEFAULT_TITLES: Record<ToastType, string> = {
  success: "Success",
  error: "Error",
  warning: "Attention",
  info: "Info",
};

const DEFAULT_DURATIONS: Record<ToastType, number> = {
  success: 4500,
  info: 4500,
  warning: 6000,
  error: 6500,
};

const TONE_STYLES: Record<
  ToastType,
  {
    border: string;
    stripe: string;
    icon: string;
    bg: string;
    progress: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  success: {
    border: "border-[var(--verified-border)]",
    stripe: "bg-[var(--verified)]",
    icon: "text-[var(--verified)]",
    bg: "bg-[var(--surface-paper)]",
    progress: "bg-[var(--verified)]",
    Icon: CheckCircle2,
  },
  error: {
    border: "border-[var(--danger-border)]",
    stripe: "bg-[var(--danger)]",
    icon: "text-[var(--danger)]",
    bg: "bg-[var(--surface-paper)]",
    progress: "bg-[var(--danger)]",
    Icon: AlertCircle,
  },
  warning: {
    border: "border-[var(--warning-border)]",
    stripe: "bg-[var(--warning)]",
    icon: "text-[var(--warning)]",
    bg: "bg-[var(--surface-paper)]",
    progress: "bg-[var(--warning)]",
    Icon: AlertTriangle,
  },
  info: {
    border: "border-[var(--accent-soft-border)]",
    stripe: "bg-[var(--accent)]",
    icon: "text-[var(--accent)]",
    bg: "bg-[var(--surface-paper)]",
    progress: "bg-[var(--accent)]",
    Icon: Info,
  },
};

const MAX_TOASTS = 5;

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const seqRef = useRef(0);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const dismissAll = useCallback(() => {
    setToasts([]);
  }, []);

  const push = useCallback(
    (type: ToastType, message: string, options?: ToastOptions): string => {
      const now = Date.now();
      const id = options?.id ?? `toast-${now}-${++seqRef.current}`;
      const duration = options?.duration ?? DEFAULT_DURATIONS[type];
      const title = options?.title ?? DEFAULT_TITLES[type];

      setToasts((prev) => {
        const duplicateRecent = prev.find(
          (t) =>
            t.type === type &&
            t.message === message &&
            now - t.createdAt < 1000
        );
        if (duplicateRecent && !options?.id) {
          return prev;
        }
        const withoutSameId = prev.filter((t) => t.id !== id);
        const next: ToastItem = {
          id,
          type,
          title,
          message,
          duration,
          action: options?.action,
          createdAt: now,
        };
        const merged = [...withoutSameId, next];
        return merged.length > MAX_TOASTS
          ? merged.slice(merged.length - MAX_TOASTS)
          : merged;
      });
      return id;
    },
    []
  );

  const value = useMemo<ToastContextValue>(
    () => ({
      push,
      success: (msg, opts) => push("success", msg, opts),
      error: (msg, opts) => push("error", msg, opts),
      warning: (msg, opts) => push("warning", msg, opts),
      info: (msg, opts) => push("info", msg, opts),
      dismiss,
      dismissAll,
    }),
    [push, dismiss, dismissAll]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-label="Notifications"
        className="no-print fixed bottom-24 md:bottom-5 left-1/2 -translate-x-1/2 md:left-auto md:translate-x-0 md:right-5 z-[100] flex flex-col gap-2.5 w-[calc(100vw-1.75rem)] md:w-[calc(100vw-2.5rem)] max-w-sm pointer-events-none"
      >
        {toasts.map((item) => (
          <ToastCard key={item.id} item={item} onDismiss={dismiss} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function ToastCard({
  item,
  onDismiss,
}: {
  item: ToastItem;
  onDismiss: (id: string) => void;
}) {
  const [paused, setPaused] = useState(false);
  const remainingRef = useRef(item.duration);
  const startedAtRef = useRef(0);

  useEffect(() => {
    if (paused || item.duration <= 0) return;
    startedAtRef.current = Date.now();
    const timer = window.setTimeout(() => {
      onDismiss(item.id);
    }, Math.max(0, remainingRef.current));

    return () => {
      window.clearTimeout(timer);
      const elapsed = Date.now() - startedAtRef.current;
      remainingRef.current = Math.max(0, remainingRef.current - elapsed);
    };
  }, [paused, item.id, item.duration, onDismiss]);

  const tone = TONE_STYLES[item.type];
  const Icon = tone.Icon;
  const isAssertive = item.type === "error" || item.type === "warning";

  return (
    <div
      role={isAssertive ? "alert" : "status"}
      aria-live={isAssertive ? "assertive" : "polite"}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className={`toast-card toast-enter pointer-events-auto relative overflow-hidden rounded-lg border shadow-lg ${tone.bg} ${tone.border}`}
    >
      {/* Solid color-coded left accent stripe */}
      <span
        aria-hidden="true"
        className={`absolute left-0 top-0 bottom-0 w-1 ${tone.stripe}`}
      />

      <div className="pl-3.5 pr-2.5 py-3 flex items-start gap-2.5">
        <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${tone.icon}`} />

        <div className="flex-1 min-w-0 space-y-1">
          <p className={`text-xs font-semibold leading-none ${tone.icon}`}>
            {item.title}
          </p>
          <p className="text-xs leading-relaxed text-[var(--ink)] break-words">
            {item.message}
          </p>
          {item.action && (
            <button
              type="button"
              onClick={() => {
                item.action?.onClick();
              }}
              className="mt-1 inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded border border-[var(--rule-strong)] bg-[var(--surface-subtle)] text-[var(--ink)] hover:bg-[var(--surface-hover)] cursor-pointer transition-colors"
            >
              {item.action.label}
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => onDismiss(item.id)}
          aria-label="Dismiss notification"
          className="p-0.5 text-[var(--ink-subtle)] hover:text-[var(--ink)] rounded cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {item.duration > 0 && (
        <div
          aria-hidden="true"
          className={`toast-progress h-0.5 w-full opacity-55 ${tone.progress}`}
          style={{ animationDuration: `${item.duration}ms` }}
        />
      )}
    </div>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return ctx;
}
