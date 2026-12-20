"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, FileText } from "lucide-react";
import type { ProformaType } from "@/lib/types";

interface ProformaSelectorProps {
  proformas: ProformaType[];
  value: string | null;
  onChange: (slug: string) => void;
  onPreload?: () => void;
}

export function ProformaSelector({
  proformas,
  value,
  onChange,
  onPreload,
}: ProformaSelectorProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const selected =
    value !== null
      ? proformas.find((item) => item.slug === value) ?? null
      : null;

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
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
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        onMouseEnter={onPreload}
        onFocus={onPreload}
        aria-haspopup="menu"
        aria-expanded={open}
        className={`h-9 px-3 text-sm font-medium border rounded-md flex items-center gap-2 cursor-pointer transition-colors ${
          selected
            ? "bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent-soft-border)]"
            : "bg-[var(--surface-paper)] text-[var(--ink)] border-[var(--rule)] hover:bg-[var(--surface-subtle)]"
        }`}
      >
        <FileText className="w-4 h-4 shrink-0" />
        <span className="truncate max-w-[160px] sm:max-w-[220px]">
          {selected ? selected.name : "Proformas"}
        </span>
        <ChevronDown
          className={`w-4 h-4 text-[var(--ink-muted)] shrink-0 transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Select proforma"
          className="absolute left-0 mt-1.5 w-[min(20rem,calc(100vw-2rem))] bg-[var(--surface-paper)] border border-[var(--rule-strong)] rounded-lg shadow-lg z-50 overflow-hidden"
        >
          <div className="px-3 py-2 bg-[var(--surface-subtle)] border-b border-[var(--rule)]">
            <p className="text-xs font-medium text-[var(--ink-muted)]">
              Available proformas
            </p>
          </div>
          <div className="py-1 max-h-80 overflow-y-auto">
            {proformas.length === 0 ? (
              <div className="px-3 py-4 text-xs text-[var(--ink-muted)]">
                No active proformas configured.
              </div>
            ) : (
              proformas.map((option) => {
                const isSelected = option.slug === selected?.slug;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={isSelected}
                    onMouseEnter={onPreload}
                    onClick={() => {
                      onChange(option.slug);
                      setOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2.5 flex items-start gap-2.5 transition-colors cursor-pointer ${
                      isSelected
                        ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                        : "text-[var(--ink)] hover:bg-[var(--surface-subtle)]"
                    }`}
                  >
                    <FileText className="w-4 h-4 mt-0.5 shrink-0" />
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium leading-snug">
                        {option.name}
                      </div>
                      {option.description && (
                        <div className="text-xs text-[var(--ink-muted)] mt-0.5 leading-snug">
                          {option.description}
                        </div>
                      )}
                    </div>
                    {isSelected && <Check className="w-4 h-4 mt-0.5 shrink-0" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
