"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import type { SubjectOption } from "@/lib/types";

interface SubjectComboboxProps {
  value: string;
  onChange: (value: string) => void;
  onSelectOption?: (option: SubjectOption) => void;
  options: SubjectOption[];
  placeholder?: string;
}

export const SubjectCombobox = React.memo(function SubjectCombobox({
  value,
  onChange,
  onSelectOption,
  options,
  placeholder = "Select or type subject",
}: SubjectComboboxProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const indexedOptions = useMemo(
    () =>
      options.map((opt) => ({
        opt,
        searchText: `${opt.label} ${opt.code}`.toLowerCase(),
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
        className="w-full bg-[#f4f7fc] focus:bg-[#e9effb] outline-none px-1 py-0.5 text-[11px] text-black placeholder:text-[#7a869a] pr-4"
      />
      <button
        type="button"
        tabIndex={-1}
        onClick={() => setOpen((prev) => !prev)}
        className="no-print absolute right-0.5 text-[#505d72] hover:text-[#152033] p-0.5 cursor-pointer"
        title="Show subjects"
        aria-label="Show subjects"
      >
        <ChevronDown className="w-3 h-3" />
      </button>

      {open && (
        <div className="no-print absolute left-0 top-full z-40 mt-0.5 w-72 max-h-56 overflow-y-auto bg-white border border-[#b8c2d0] rounded-md shadow-lg text-left">
          {filteredOptions.length > 0 ? (
            filteredOptions.map(({ opt }) => (
              <button
                key={`${opt.label}::${opt.code}`}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  if (onSelectOption) {
                    onSelectOption(opt);
                  } else {
                    onChange(opt.label);
                  }
                  setOpen(false);
                }}
                className={`w-full text-left px-2.5 py-1.5 text-xs hover:bg-[#eef1fa] cursor-pointer flex items-center justify-between gap-2 ${
                  opt.label === value
                    ? "bg-[#eef1fa] font-semibold text-[#0a1a78]"
                    : "text-[#152033]"
                }`}
              >
                <span className="truncate">{opt.label}</span>
                {opt.code && (
                  <span className="font-mono text-[10px] text-[#505d72] shrink-0">
                    {opt.code}
                  </span>
                )}
              </button>
            ))
          ) : (
            <div className="px-2.5 py-2 text-xs text-[#505d72]">
              {value.trim()
                ? `No matching subject; keeping "${value.trim()}"`
                : "No subjects configured in database yet. Type a custom subject."}
            </div>
          )}
        </div>
      )}
    </div>
  );
});
