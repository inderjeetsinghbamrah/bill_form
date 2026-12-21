"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import type { ClassOption } from "@/lib/types";

interface ClassComboboxProps {
  value: string;
  onChange: (value: string) => void;
  options: ClassOption[];
  placeholder?: string;
  variant?: "sheet" | "field";
}

export const ClassCombobox = React.memo(function ClassCombobox({
  value,
  onChange,
  options,
  placeholder = "Class",
  variant = "sheet",
}: ClassComboboxProps) {
  const isField = variant === "field";
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const indexedOptions = useMemo(
    () =>
      options.map((opt) => ({
        opt,
        searchText: `${opt.label} ${opt.courseName} ${opt.semester} ${opt.code}`.toLowerCase(),
      })),
    [options]
  );

  const filteredOptions = useMemo(() => {
    if (!open) return [];
    const q = value.trim().toLowerCase();
    if (!q) return indexedOptions;
    return indexedOptions.filter((item) => item.searchText.includes(q));
  }, [indexedOptions, value, open]);

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  if (options.length === 0) {
    return (
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={
          isField
            ? "w-full h-11 px-3 text-base sm:text-sm bg-[var(--surface-subtle)] text-[var(--ink)] border border-[var(--rule)] rounded-lg placeholder:text-[var(--ink-subtle)] focus:outline-none focus:border-[var(--focus-ring)]"
            : "w-full bg-[#f4f7fc] focus:bg-[#e9effb] outline-none px-1 text-center text-[11px] text-black placeholder:text-[#7a869a]"
        }
      />
    );
  }

  return (
    <div
      ref={containerRef}
      className={
        isField
          ? "relative w-full flex items-center"
          : "relative w-full h-full flex items-center"
      }
    >
      <input
        type="text"
        value={value}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        placeholder={placeholder}
        className={
          isField
            ? "w-full h-11 px-3 pr-10 text-base sm:text-sm bg-[var(--surface-subtle)] text-[var(--ink)] border border-[var(--rule)] rounded-lg placeholder:text-[var(--ink-subtle)] focus:outline-none focus:border-[var(--focus-ring)]"
            : "w-full bg-[#f4f7fc] focus:bg-[#e9effb] outline-none px-1 py-0.5 text-[11px] text-center text-black placeholder:text-[#7a869a] pr-3.5"
        }
      />
      <button
        type="button"
        tabIndex={isField ? 0 : -1}
        onClick={() => setOpen((prev) => !prev)}
        className={
          isField
            ? "no-print absolute right-1.5 w-8 h-8 rounded-md flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-hover)] cursor-pointer transition-colors"
            : "no-print absolute right-0 text-[#505d72] hover:text-[#152033] p-0.5 cursor-pointer"
        }
        title="Show classes"
        aria-label="Show classes"
      >
        <ChevronDown
          className={`${isField ? "w-4 h-4" : "w-2.5 h-2.5"} transition-transform ${
            isField && open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div
          className={
            isField
              ? "no-print absolute left-0 right-0 top-full z-40 mt-1 max-h-56 overflow-y-auto bg-[var(--surface-paper)] border border-[var(--rule-strong)] rounded-xl shadow-xl text-left divide-y divide-[var(--rule)]"
              : "no-print absolute left-0 top-full z-40 mt-0.5 w-60 max-h-52 overflow-y-auto bg-white border border-[#b8c2d0] rounded-md shadow-lg text-left"
          }
        >
          {filteredOptions.length > 0 ? (
            filteredOptions.map(({ opt }) => (
              <button
                key={`${opt.label}::${opt.courseName}::${opt.semester}`}
                type="button"
                onMouseDown={(e) => {
                  if (!isField) {
                    e.preventDefault();
                    onChange(opt.label);
                    setOpen(false);
                  }
                }}
                onClick={() => {
                  if (isField) {
                    onChange(opt.label);
                    setOpen(false);
                  }
                }}
                className={
                  isField
                    ? `w-full text-left px-3 py-2.5 text-sm cursor-pointer transition-colors ${
                        opt.label === value
                          ? "bg-[var(--accent-soft)] font-semibold text-[var(--accent)]"
                          : "text-[var(--ink)] hover:bg-[var(--surface-subtle)]"
                      }`
                    : `w-full text-left px-2.5 py-1.5 text-xs hover:bg-[#eef1fa] cursor-pointer ${
                        opt.label === value
                          ? "bg-[#eef1fa] font-semibold text-[#0a1a78]"
                          : "text-[#152033]"
                      }`
                }
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-medium">{opt.label}</span>
                  {opt.code && (
                    <span
                      className={`font-mono shrink-0 ${
                        isField
                          ? "text-[11px] px-1.5 py-0.5 rounded bg-[var(--surface-subtle)] text-[var(--ink-muted)]"
                          : "text-[10px] text-[#505d72]"
                      }`}
                    >
                      {opt.code}
                    </span>
                  )}
                </div>
                {(opt.courseName || opt.semester) && (
                  <div
                    className={`truncate mt-0.5 ${
                      isField
                        ? "text-xs text-[var(--ink-muted)]"
                        : "text-[10px] text-[#505d72]"
                    }`}
                  >
                    {[opt.courseName, opt.semester].filter(Boolean).join(", ")}
                  </div>
                )}
              </button>
            ))
          ) : (
            <div
              className={`px-3 py-2.5 text-xs ${
                isField ? "text-[var(--ink-muted)]" : "text-[#505d72]"
              }`}
            >
              No matching preset; keeping &ldquo;{value}&rdquo;
            </div>
          )}
        </div>
      )}
    </div>
  );
});
