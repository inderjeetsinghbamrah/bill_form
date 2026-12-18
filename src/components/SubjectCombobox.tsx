"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";

interface SubjectComboboxProps {
  value: string;
  onChange: (value: string) => void;
  options: string[];
  placeholder?: string;
}

export function SubjectCombobox({
  value,
  onChange,
  options,
  placeholder = "Select or type subject",
}: SubjectComboboxProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const filteredOptions = useMemo(() => {
    const q = value.trim().toLowerCase();
    if (!q) return options;
    return options.filter((opt) => opt.toLowerCase().includes(q));
  }, [options, value]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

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
        className="w-full bg-blue-50/40 focus:bg-blue-50 outline-none px-1 py-0.5 text-[11px] text-black placeholder:text-slate-400 pr-4"
      />
      <button
        type="button"
        tabIndex={-1}
        onClick={() => setOpen((prev) => !prev)}
        className="no-print absolute right-0.5 text-slate-500 hover:text-slate-800 p-0.5 cursor-pointer"
        title="Show subjects"
      >
        <ChevronDown className="w-3 h-3" />
      </button>

      {open && (
        <div className="no-print absolute left-0 top-full z-40 mt-0.5 w-64 max-h-48 overflow-y-auto bg-white border border-slate-300 rounded shadow-lg text-left">
          {filteredOptions.length > 0 ? (
            filteredOptions.map((opt) => (
              <button
                key={opt}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  onChange(opt);
                  setOpen(false);
                }}
                className={`w-full text-left px-2.5 py-1.5 text-xs hover:bg-blue-50 cursor-pointer ${
                  opt === value ? "bg-blue-50 font-semibold text-[#0A1F68]" : "text-slate-800"
                }`}
              >
                {opt}
              </button>
            ))
          ) : (
            <div className="px-2.5 py-2 text-xs text-slate-500">
              No matching preset — keeping &ldquo;{value}&rdquo;
            </div>
          )}
        </div>
      )}
    </div>
  );
}
