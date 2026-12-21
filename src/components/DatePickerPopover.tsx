"use client";

import React, { useEffect, useRef, useState } from "react";
import { Calendar, ChevronLeft, ChevronRight, X } from "lucide-react";

interface DatePickerPopoverProps {
  value: string;
  onChange: (value: string) => void;
  allowRanges?: boolean;
  placeholder?: string;
  align?: "left" | "center";
  className?: string;
  variant?: "sheet" | "field";
}

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

function formatDDMMYYYY(year: number, monthIndex: number, day: number): string {
  const d = String(day).padStart(2, "0");
  const m = String(monthIndex + 1).padStart(2, "0");
  return `${d}/${m}/${year}`;
}

export function DatePickerPopover({
  value,
  onChange,
  allowRanges = false,
  placeholder = "DD/MM/YYYY",
  align = "center",
  className = "",
  variant = "sheet",
}: DatePickerPopoverProps) {
  const isField = variant === "field";
  const [open, setOpen] = useState(false);
  const [pickMode, setPickMode] = useState<"single" | "range">(
    allowRanges ? "range" : "single"
  );
  const [rangeStart, setRangeStart] = useState<{
    y: number;
    m: number;
    d: number;
  } | null>(null);

  const [viewYear, setViewYear] = useState(2026);
  const [viewMonth, setViewMonth] = useState(11);
  const containerRef = useRef<HTMLDivElement>(null);

  const toggleCalendar = () => {
    if (!open) {
      const today = new Date();
      setViewYear(today.getFullYear());
      setViewMonth(today.getMonth());
    }
    setOpen((prev) => !prev);
  };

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

  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const appendOrSet = (formatted: string) => {
    if (!allowRanges) {
      onChange(formatted);
      setOpen(false);
      return;
    }
    const existing = value.trim();
    onChange(existing ? `${existing}, ${formatted}` : formatted);
  };

  const handleDayClick = (day: number) => {
    if (pickMode === "single" || !allowRanges) {
      appendOrSet(formatDDMMYYYY(viewYear, viewMonth, day));
      return;
    }

    if (!rangeStart) {
      setRangeStart({ y: viewYear, m: viewMonth, d: day });
      return;
    }

    const startTime = new Date(rangeStart.y, rangeStart.m, rangeStart.d).getTime();
    const endTime = new Date(viewYear, viewMonth, day).getTime();

    const [first, second] =
      startTime <= endTime
        ? [rangeStart, { y: viewYear, m: viewMonth, d: day }]
        : [{ y: viewYear, m: viewMonth, d: day }, rangeStart];

    const firstStr = formatDDMMYYYY(first.y, first.m, first.d);
    const secondStr = formatDDMMYYYY(second.y, second.m, second.d);

    if (firstStr === secondStr) {
      appendOrSet(firstStr);
    } else {
      appendOrSet(`${firstStr} to ${secondStr}`);
    }
    setRangeStart(null);
  };

  const isRangeStartDay = (day: number) =>
    rangeStart &&
    rangeStart.y === viewYear &&
    rangeStart.m === viewMonth &&
    rangeStart.d === day;

  return (
    <div ref={containerRef} className="relative w-full flex items-center">
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={
          isField
            ? `w-full h-11 px-3 pr-11 text-base sm:text-sm bg-[var(--surface-subtle)] text-[var(--ink)] border border-[var(--rule)] rounded-lg placeholder:text-[var(--ink-subtle)] focus:outline-none focus:border-[var(--focus-ring)] ${className}`
            : `w-full bg-[#f4f7fc] focus:bg-[#e9effb] outline-none px-1 pr-5 text-black placeholder:text-[#7a869a] ${
                align === "center" ? "text-center" : "text-left"
              } ${className}`
        }
      />
      <button
        type="button"
        tabIndex={isField ? 0 : -1}
        onClick={toggleCalendar}
        title="Open calendar"
        aria-label="Open calendar"
        className={
          isField
            ? "no-print absolute right-1.5 w-8 h-8 rounded-md flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--accent)] hover:bg-[var(--surface-hover)] cursor-pointer transition-colors"
            : "no-print absolute right-0.5 text-[#505d72] hover:text-[#0a1a78] p-0.5 cursor-pointer"
        }
      >
        <Calendar className={isField ? "w-4 h-4" : "w-3.5 h-3.5"} />
      </button>

      {open && (
        <div
          className={
            isField
              ? "no-print absolute left-0 top-full z-50 mt-1.5 w-[min(18rem,calc(100vw-2.5rem))] bg-[var(--surface-paper)] border border-[var(--rule-strong)] rounded-xl shadow-xl p-3 text-[var(--ink)]"
              : "no-print absolute left-0 top-full z-50 mt-1 w-64 bg-white border border-[#b8c2d0] rounded-lg shadow-lg p-2.5 text-[#152033]"
          }
        >
          {/* Mode Switcher when ranges allowed */}
          {allowRanges && (
            <div
              className={`flex items-center justify-between gap-1 mb-2 p-0.5 rounded-md text-[11px] border ${
                isField
                  ? "bg-[var(--surface-subtle)] border-[var(--rule)]"
                  : "bg-[#f4f6f9] border-[#d3d9e2]"
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  setPickMode("range");
                  setRangeStart(null);
                }}
                className={`flex-1 py-1.5 rounded font-medium cursor-pointer ${
                  pickMode === "range"
                    ? isField
                      ? "bg-[var(--surface-paper)] text-[var(--accent)] border border-[var(--rule)]"
                      : "bg-white text-[#0a1a78] border border-[#d3d9e2]"
                    : isField
                      ? "text-[var(--ink-muted)]"
                      : "text-[#505d72]"
                }`}
              >
                Date range
              </button>
              <button
                type="button"
                onClick={() => {
                  setPickMode("single");
                  setRangeStart(null);
                }}
                className={`flex-1 py-1.5 rounded font-medium cursor-pointer ${
                  pickMode === "single"
                    ? isField
                      ? "bg-[var(--surface-paper)] text-[var(--accent)] border border-[var(--rule)]"
                      : "bg-white text-[#0a1a78] border border-[#d3d9e2]"
                    : isField
                      ? "text-[var(--ink-muted)]"
                      : "text-[#505d72]"
                }`}
              >
                Single date
              </button>
            </div>
          )}

          {/* Month Header */}
          <div className="flex items-center justify-between mb-2">
            <button
              type="button"
              onClick={prevMonth}
              aria-label="Previous month"
              className={`p-1.5 rounded cursor-pointer ${
                isField ? "hover:bg-[var(--surface-subtle)]" : "hover:bg-[#edf1f6]"
              }`}
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span
              className={`text-xs font-semibold ${
                isField ? "text-[var(--ink)]" : "text-[#152033]"
              }`}
            >
              {MONTH_NAMES[viewMonth]} {viewYear}
            </span>
            <button
              type="button"
              onClick={nextMonth}
              aria-label="Next month"
              className={`p-1.5 rounded cursor-pointer ${
                isField ? "hover:bg-[var(--surface-subtle)]" : "hover:bg-[#edf1f6]"
              }`}
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Weekday Headers */}
          <div
            className={`grid grid-cols-7 gap-0.5 text-center text-[10px] font-semibold mb-1 ${
              isField ? "text-[var(--ink-subtle)]" : "text-[#667389]"
            }`}
          >
            {WEEKDAYS.map((w) => (
              <div key={w}>{w}</div>
            ))}
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 gap-0.5 text-center text-xs tabular-nums">
            {Array.from({ length: firstWeekday }).map((_, i) => (
              <div key={`empty-${i}`} />
            ))}
            {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => {
              const selectedStart = isRangeStartDay(day);
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => handleDayClick(day)}
                  className={`py-1.5 rounded text-[11px] font-medium cursor-pointer ${
                    selectedStart
                      ? "bg-[var(--accent-btn)] text-white font-semibold"
                      : isField
                        ? "hover:bg-[var(--accent-soft)] text-[var(--ink)]"
                        : "hover:bg-[#eef1fa] text-[#152033]"
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>

          {/* Helper & Actions */}
          <div
            className={`mt-2 pt-2 border-t flex items-center justify-between text-[10px] ${
              isField
                ? "border-[var(--rule)] text-[var(--ink-muted)]"
                : "border-[#d3d9e2] text-[#505d72]"
            }`}
          >
            <span>
              {allowRanges
                ? pickMode === "range"
                  ? rangeStart
                    ? "Tap end date"
                    : "Tap start date"
                  : "Tap date to add"
                : "Tap date"}
            </span>
            <div className="flex items-center gap-2.5">
              {value && (
                <button
                  type="button"
                  onClick={() => {
                    onChange("");
                    setRangeStart(null);
                  }}
                  className={`hover:underline cursor-pointer ${
                    isField ? "text-[var(--danger)]" : "text-[#9f1239]"
                  }`}
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                className={`font-semibold cursor-pointer inline-flex items-center gap-0.5 ${
                  isField
                    ? "text-[var(--ink)] hover:text-[var(--accent)]"
                    : "text-[#152033] hover:text-[#0a1a78]"
                }`}
              >
                <X className="w-3 h-3" />
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
