"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";
import type { ClassRecord } from "@/lib/types";

interface ClassMultiSelectProps {
  classes: ClassRecord[];
  selectedIds: string[];
  applyAll: boolean;
  onChange: (next: { classIds: string[]; applyAll: boolean }) => void;
}

export function ClassMultiSelect({
  classes,
  selectedIds,
  applyAll,
  onChange,
}: ClassMultiSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const activeClasses = useMemo(
    () => classes.filter((c) => c.is_active),
    [classes]
  );

  const classById = useMemo(() => {
    const map = new Map<string, ClassRecord>();
    for (const c of classes) map.set(c.id, c);
    return map;
  }, [classes]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const filteredClasses = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return activeClasses;
    return activeClasses.filter((c) =>
      `${c.class_name} ${c.course_name} ${c.semester} ${c.code}`
        .toLowerCase()
        .includes(q)
    );
  }, [activeClasses, query]);

  useEffect(() => {
    if (!open) return;
    searchRef.current?.focus();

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
        e.stopPropagation();
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown, true);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [open]);

  const triggerLabel = useMemo(() => {
    if (applyAll) return "All classes";
    if (selectedIds.length === 0) return "Select classes (optional)";
    if (selectedIds.length === 1) {
      return classById.get(selectedIds[0])?.class_name ?? "1 class selected";
    }
    if (selectedIds.length === 2) {
      const names = selectedIds
        .map((id) => classById.get(id)?.class_name)
        .filter(Boolean);
      return names.length === 2 ? names.join(", ") : "2 classes selected";
    }
    return `${selectedIds.length} classes selected`;
  }, [applyAll, selectedIds, classById]);

  const toggleClass = (id: string) => {
    if (applyAll) {
      // Switching off "All" keeps only the clicked class or removes it from all
      onChange({
        applyAll: false,
        classIds: activeClasses.map((c) => c.id).filter((cid) => cid !== id),
      });
      return;
    }
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onChange({ applyAll: false, classIds: [...next] });
  };

  const selectAllVisible = () => {
    const next = new Set(selectedIds);
    for (const c of filteredClasses) next.add(c.id);
    onChange({ applyAll: false, classIds: [...next] });
  };

  return (
    <div ref={containerRef} className="space-y-1.5">
      <div className="relative">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-haspopup="listbox"
          aria-expanded={open}
          className="w-full min-h-9 px-3 py-1.5 bg-[var(--surface-paper)] border border-[var(--rule)] rounded-md text-xs flex items-center justify-between gap-2 text-left cursor-pointer hover:border-[var(--rule-strong)]"
        >
          <span
            className={`truncate ${
              applyAll || selectedIds.length > 0
                ? "text-[var(--ink)] font-medium"
                : "text-[var(--ink-subtle)]"
            }`}
          >
            {triggerLabel}
          </span>
          <ChevronDown
            className={`w-3.5 h-3.5 text-[var(--ink-muted)] shrink-0 transition-transform ${
              open ? "rotate-180" : ""
            }`}
          />
        </button>

        {open && (
          <div className="absolute left-0 right-0 top-full z-50 mt-1 bg-[var(--surface-paper)] border border-[var(--rule-strong)] rounded-md shadow-xl overflow-hidden">
            <div className="p-2 border-b border-[var(--rule)] bg-[var(--surface-subtle)] space-y-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[var(--ink-subtle)] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search class, course, sem, or code"
                  className="w-full h-8 pl-7 pr-2 text-xs bg-[var(--surface-paper)] border border-[var(--rule)] rounded text-[var(--ink)]"
                />
              </div>

              <div className="flex items-center justify-between gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      applyAll: !applyAll,
                      classIds: [],
                    })
                  }
                  className={`px-2 py-1 rounded border font-medium cursor-pointer transition-colors ${
                    applyAll
                      ? "bg-[var(--accent-btn)] border-[var(--accent-btn)] text-[var(--accent-ink)]"
                      : "bg-[var(--surface-paper)] border-[var(--rule)] text-[var(--ink)] hover:bg-[var(--surface-hover)]"
                  }`}
                >
                  {applyAll ? "All classes selected" : "Map to all classes"}
                </button>

                <div className="flex items-center gap-2">
                  {filteredClasses.length > 0 && !applyAll && (
                    <button
                      type="button"
                      onClick={selectAllVisible}
                      className="text-[var(--accent)] hover:underline cursor-pointer"
                    >
                      Select all
                    </button>
                  )}
                  {(applyAll || selectedIds.length > 0) && (
                    <button
                      type="button"
                      onClick={() => onChange({ applyAll: false, classIds: [] })}
                      className="text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="max-h-52 overflow-y-auto divide-y divide-[var(--rule)]">
              {activeClasses.length === 0 ? (
                <div className="px-3 py-5 text-center text-xs text-[var(--ink-muted)]">
                  No classes added yet. Add them in the Classes / Sem / Course tab, or select &ldquo;Map to all classes&rdquo;.
                </div>
              ) : filteredClasses.length === 0 ? (
                <div className="px-3 py-4 text-center text-xs text-[var(--ink-muted)]">
                  No matching classes.
                </div>
              ) : (
                filteredClasses.map((c) => {
                  const checked = applyAll || selectedSet.has(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      role="option"
                      aria-selected={checked}
                      onClick={() => toggleClass(c.id)}
                      className={`w-full px-3 py-2 text-left text-xs flex items-center gap-2.5 hover:bg-[var(--surface-subtle)] cursor-pointer ${
                        checked ? "bg-[var(--accent-soft)]" : ""
                      }`}
                    >
                      <span
                        className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                          checked
                            ? "bg-[var(--accent-btn)] border-[var(--accent-btn)] text-[var(--accent-ink)]"
                            : "border-[var(--rule-strong)] bg-[var(--surface-paper)]"
                        }`}
                      >
                        {checked && <Check className="w-3 h-3" />}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-[var(--ink)] truncate">
                            {c.class_name}
                          </span>
                          {c.code && (
                            <span className="font-mono text-[10px] text-[var(--accent)] shrink-0">
                              {c.code}
                            </span>
                          )}
                        </div>
                        {(c.course_name || c.semester) && (
                          <div className="text-[10px] text-[var(--ink-muted)] truncate">
                            {[c.course_name, c.semester].filter(Boolean).join(", ")}
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>

      {/* Selected chips */}
      {applyAll ? (
        <p className="text-[11px] text-[var(--ink-muted)]">
          Applies to all current and future classes.
        </p>
      ) : (
        selectedIds.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {selectedIds.map((id) => {
              const cls = classById.get(id);
              const label = cls?.class_name ?? "Class";
              return (
                <span
                  key={id}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--accent-soft)] border border-[var(--accent-soft-border)] text-[var(--accent)] text-[11px] font-medium"
                >
                  <span>{label}</span>
                  <button
                    type="button"
                    onClick={() => toggleClass(id)}
                    aria-label={`Remove ${label}`}
                    className="hover:opacity-75 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              );
            })}
          </div>
        )
      )}
    </div>
  );
}
