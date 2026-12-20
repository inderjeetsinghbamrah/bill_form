"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import type { ClassOption } from "@/lib/types";

interface ClassComboboxProps {
  value: string;
  onChange: (value: string) => void;
  options: ClassOption[];
  placeholder?: string;
}

export const ClassCombobox = React.memo(function ClassCombobox({
  value,
  onChange,
  options,
  placeholder = "Class",
}: ClassComboboxProps) {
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
        className="w-full bg-[#f4f7fc] focus:bg-[#e9effb] outline-none px-1 text-center text-[11px] text-black placeholder:text-[#7a869a]"
      />
    );
  }

  return (
    <div ref={containerRef} className="relative w-full h-full flex items-center">
      <input
        type="text"
        value={value}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        placeholder={placeholder}
        className="w-full bg-[#f4f7fc] focus:bg-[#e9effb] outline-none px-1 py-0.5 text-[11px] text-center text-black placeholder:text-[#7a869a] pr-3.5"
      />
      <button
        type="button"
        tabIndex={-1}
        onClick={() => setOpen((prev) => !prev)}
        className="no-print absolute right-0 text-[#505d72] hover:text-[#152033] p-0.5 cursor-pointer"
        title="Show classes"
        aria-label="Show classes"
      >
        <ChevronDown className="w-2.5 h-2.5" />
      </button>

      {open && (
        <div className="no-print absolute left-0 top-full z-40 mt-0.5 w-60 max-h-52 overflow-y-auto bg-white border border-[#b8c2d0] rounded-md shadow-lg text-left">
          {filteredOptions.length > 0 ? (
            filteredOptions.map(({ opt }) => (
              <button
                key={`${opt.label}::${opt.courseName}::${opt.semester}`}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  onChange(opt.label);
                  setOpen(false);
                }}
                className={`w-full text-left px-2.5 py-1.5 text-xs hover:bg-[#eef1fa] cursor-pointer ${
                  opt.label === value
                    ? "bg-[#eef1fa] font-semibold text-[#0a1a78]"
                    : "text-[#152033]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-medium">{opt.label}</span>
                  {opt.code && (
                    <span className="font-mono text-[10px] text-[#505d72] shrink-0">
                      {opt.code}
                    </span>
                  )}
                </div>
                {(opt.courseName || opt.semester) && (
                  <div className="text-[10px] text-[#505d72] truncate">
                    {[opt.courseName, opt.semester].filter(Boolean).join(", ")}
                  </div>
                )}
              </button>
            ))
          ) : (
            <div className="px-2.5 py-2 text-xs text-[#505d72]">
              No matching preset; keeping &ldquo;{value}&rdquo;
            </div>
          )}
        </div>
      )}
    </div>
  );
});
