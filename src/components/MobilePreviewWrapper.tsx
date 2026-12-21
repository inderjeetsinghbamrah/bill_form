"use client";

import React, { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { FileCheck2, Maximize2, Minimize2, PenLine } from "lucide-react";

const A4_PX_WIDTH = 794; // 210mm at 96dpi
const MOBILE_MEDIA_QUERY = "(max-width: 767px)";

function subscribeMobileViewport(callback: () => void) {
  const mq = window.matchMedia(MOBILE_MEDIA_QUERY);
  mq.addEventListener("change", callback);
  return () => mq.removeEventListener("change", callback);
}

function getMobileViewportSnapshot(): boolean {
  return window.matchMedia(MOBILE_MEDIA_QUERY).matches;
}

function getServerMobileViewportSnapshot(): boolean {
  return false;
}

interface MobilePreviewWrapperProps {
  isMobilePreviewActive: boolean;
  onBackToEdit: () => void;
  children: React.ReactNode;
}

export function MobilePreviewWrapper({
  isMobilePreviewActive,
  onBackToEdit,
  children,
}: MobilePreviewWrapperProps) {
  const [fitMode, setFitMode] = useState<"fit" | "full">("fit");
  const [scale, setScale] = useState(1);
  const [sheetHeight, setSheetHeight] = useState(1123);
  const isMobileViewport = useSyncExternalStore(
    subscribeMobileViewport,
    getMobileViewportSnapshot,
    getServerMobileViewportSnapshot
  );

  const outerRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isMobileViewport || !isMobilePreviewActive || fitMode !== "fit") {
      return;
    }

    const updateScale = () => {
      if (outerRef.current) {
        const w = outerRef.current.clientWidth;
        if (w > 0) {
          setScale(Math.min(1, w / A4_PX_WIDTH));
        }
      }
      if (innerRef.current) {
        const h = innerRef.current.scrollHeight;
        if (h > 0) {
          setSheetHeight(h);
        }
      }
    };

    updateScale();
    const ro = new ResizeObserver(updateScale);
    if (outerRef.current) ro.observe(outerRef.current);
    if (innerRef.current) ro.observe(innerRef.current);

    return () => ro.disconnect();
  }, [isMobileViewport, isMobilePreviewActive, fitMode]);

  const shouldScale =
    isMobileViewport && isMobilePreviewActive && fitMode === "fit" && scale < 1;

  return (
    <div className="space-y-3 print:space-y-0">
      {isMobilePreviewActive && (
        <div className="no-print md:hidden flex items-center justify-between gap-2 bg-[var(--surface-paper)] border border-[var(--rule)] rounded-xl px-3 py-2 shadow-xs">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-7 h-7 rounded-lg bg-[var(--verified-soft)] text-[var(--verified)] flex items-center justify-center shrink-0">
              <FileCheck2 className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold text-[var(--ink)] truncate">
                A4 Print Preview
              </p>
              <p className="text-[10px] text-[var(--ink-muted)] truncate">
                {fitMode === "fit" ? "Scaled to fit screen" : "100% zoom — swipe to pan"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="flex items-center bg-[var(--surface-subtle)] border border-[var(--rule)] rounded-lg p-0.5">
              <button
                type="button"
                onClick={() => setFitMode("fit")}
                title="Fit A4 to screen width"
                className={`h-7 px-2 rounded-md text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
                  fitMode === "fit"
                    ? "bg-[var(--surface-paper)] text-[var(--accent)] shadow-xs"
                    : "text-[var(--ink-muted)]"
                }`}
              >
                <Minimize2 className="w-3 h-3" />
                Fit
              </button>
              <button
                type="button"
                onClick={() => setFitMode("full")}
                title="View 100% A4 size"
                className={`h-7 px-2 rounded-md text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
                  fitMode === "full"
                    ? "bg-[var(--surface-paper)] text-[var(--accent)] shadow-xs"
                    : "text-[var(--ink-muted)]"
                }`}
              >
                <Maximize2 className="w-3 h-3" />
                100%
              </button>
            </div>

            <button
              type="button"
              onClick={onBackToEdit}
              className="h-8 px-2.5 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-semibold flex items-center gap-1 cursor-pointer"
            >
              <PenLine className="w-3.5 h-3.5" />
              Edit
            </button>
          </div>
        </div>
      )}

      <div
        ref={outerRef}
        className={`mobile-a4-outer ${
          shouldScale
            ? "overflow-hidden mx-auto"
            : isMobileViewport && isMobilePreviewActive
              ? "overflow-x-auto pb-28"
              : ""
        }`}
        style={
          shouldScale
            ? { height: `${Math.ceil(sheetHeight * scale) + 12}px` }
            : undefined
        }
      >
        <div
          ref={innerRef}
          className="mobile-a4-inner"
          style={
            shouldScale
              ? {
                  width: `${A4_PX_WIDTH}px`,
                  transform: `scale(${scale})`,
                  transformOrigin: "top left",
                }
              : undefined
          }
        >
          {children}
        </div>
      </div>

      {isMobilePreviewActive && <div className="no-print md:hidden h-24" />}
    </div>
  );
}
