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
}: DatePickerPopoverProps) {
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
        className={`w-full bg-blue-50/40 focus:bg-blue-50 outline-none px-1 pr-5 text-black placeholder:text-slate-400 ${
          align === "center" ? "text-center" : "text-left"
        } ${className}`}
      />
      <button
        type="button"
        tabIndex={-1}
        onClick={toggleCalendar}
        title="Open Calendar"
        className="no-print absolute right-0.5 text-slate-500 hover:text-[#0A1F68] p-0.5 cursor-pointer"
      >
        <Calendar className="w-3.5 h-3.5" />
      </button>

      {open && (
        <div className="no-print absolute left-0 top-full z-50 mt-1 w-64 bg-white border border-slate-300 rounded-lg shadow-xl p-2.5 text-slate-800">
          {/* Mode Switcher when ranges allowed */}
          {allowRanges && (
            <div className="flex items-center justify-between gap-1 mb-2 bg-slate-100 p-0.5 rounded text-[11px]">
              <button
                type="button"
                onClick={() => {
                  setPickMode("range");
                  setRangeStart(null);
                }}
                className={`flex-1 py-1 rounded font-medium cursor-pointer ${
                  pickMode === "range"
                    ? "bg-white text-[#0A1F68] shadow-xs"
                    : "text-slate-600"
                }`}
              >
                Date Range
              </button>
              <button
                type="button"
                onClick={() => {
                  setPickMode("single");
                  setRangeStart(null);
                }}
                className={`flex-1 py-1 rounded font-medium cursor-pointer ${
                  pickMode === "single"
                    ? "bg-white text-[#0A1F68] shadow-xs"
                    : "text-slate-600"
                }`}
              >
                Single Date
              </button>
            </div>
          )}

          {/* Month Header */}
          <div className="flex items-center justify-between mb-2">
            <button
              type="button"
              onClick={prevMonth}
              className="p-1 hover:bg-slate-100 rounded cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs font-bold text-slate-900">
              {MONTH_NAMES[viewMonth]} {viewYear}
            </span>
            <button
              type="button"
              onClick={nextMonth}
              className="p-1 hover:bg-slate-100 rounded cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-0.5 text-center text-[10px] font-semibold text-slate-500 mb-1">
            {WEEKDAYS.map((w) => (
              <div key={w}>{w}</div>
            ))}
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 gap-0.5 text-center text-xs">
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
                  className={`py-1 rounded text-[11px] font-medium cursor-pointer ${
                    selectedStart
                      ? "bg-[#0A1F68] text-white font-bold"
                      : "hover:bg-blue-50 text-slate-800"
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>

          {/* Helper & Actions */}
          <div className="mt-2 pt-2 border-t border-slate-200 flex items-center justify-between text-[10px] text-slate-500">
            <span>
              {allowRanges
                ? pickMode === "range"
                  ? rangeStart
                    ? "Click end date"
                    : "Click start date"
                  : "Click date to add"
                : "Click date"}
            </span>
            <div className="flex items-center gap-2">
              {value && (
                <button
                  type="button"
                  onClick={() => {
                    onChange("");
                    setRangeStart(null);
                  }}
                  className="text-red-600 hover:underline cursor-pointer"
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="text-slate-700 hover:text-slate-900 font-semibold cursor-pointer inline-flex items-center gap-0.5"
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
