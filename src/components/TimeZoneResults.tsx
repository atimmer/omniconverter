"use client";

import { useRef, useState } from "react";
import type { TimeZoneRow } from "../conversions/timeZone";
import { cn } from "../lib/utils";

type Props = {
  rows: TimeZoneRow[];
  date: TimeZoneRow["date"];
  source: string;
  target?: string;
};

function TimeCopy({
  name,
  clock,
  full,
}: {
  name: string;
  clock: string;
  full: string;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState("");

  async function copy(value: string) {
    setOpen(false);
    trigger.current?.focus();
    try {
      await navigator.clipboard.writeText(value);
      setStatus("Copied");
    } catch {
      setStatus("Copy failed");
    }
    setTimeout(() => setStatus(""), 1500);
  }

  return (
    <div
      className="relative shrink-0"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          setOpen(false);
          trigger.current?.focus();
        }
      }}
    >
      <button
        type="button"
        ref={trigger}
        aria-label={`Copy ${name} time`}
        aria-expanded={open}
        title="Copy time or date and time"
        onClick={(event) => {
          event.currentTarget.focus();
          setStatus("");
          setOpen(!open);
        }}
        className="grid size-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-indigo-700 aria-expanded:bg-indigo-100 aria-expanded:text-indigo-700"
      >
        <svg
          aria-hidden="true"
          width="17"
          height="17"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect x="8" y="8" width="13" height="13" rx="2.5" />
          <path d="M15.5 5V4.5a2 2 0 0 0-2-2h-9a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2H5" />
        </svg>
      </button>
      {open && (
        <div
          className="absolute right-0 top-full z-10 w-44 rounded-xl border border-slate-200 bg-white p-1 text-sm font-medium text-slate-700 shadow-lg"
          onMouseDown={(event) => event.preventDefault()}
        >
          <button
            type="button"
            className="w-full rounded-lg px-3 py-2 text-left hover:bg-slate-100"
            onClick={() => void copy(clock)}
          >
            Copy time
          </button>
          <button
            type="button"
            className="w-full rounded-lg px-3 py-2 text-left hover:bg-slate-100"
            onClick={() => void copy(full)}
          >
            Copy with date
          </button>
        </div>
      )}
      <span
        role="status"
        className="absolute right-0 bottom-full z-10 whitespace-nowrap rounded-md bg-slate-900 px-2 py-1 text-xs text-white empty:hidden"
      >
        {status}
      </span>
    </div>
  );
}

export default function TimeZoneResults({ rows, date, source, target }: Props) {
  const [use12Hour, setUse12Hour] = useState(false);
  const precise = rows.some((row) => row.copy.includes("."));
  return (
    <div className="-m-6">
      <div className="flex items-center justify-between gap-2 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-2 text-sm font-medium text-slate-600">
          <svg
            aria-hidden="true"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            className="hidden sm:block"
          >
            <rect x="3" y="5" width="18" height="16" rx="3" />
            <path d="M7.5 3v4m9-4v4M3 10h18" />
          </svg>
          {date.toLocaleString("en-GB", {
            weekday: "short",
            day: "numeric",
            month: "short",
            year: "numeric",
          })}
        </div>
        <div
          role="group"
          aria-label="Time format"
          className="flex rounded-lg bg-slate-100 p-1"
        >
          {[12, 24].map((hours) => (
            <button
              type="button"
              key={hours}
              onClick={() => setUse12Hour(hours === 12)}
              aria-pressed={use12Hour === (hours === 12)}
              className="rounded-md px-3 py-1 text-xs font-semibold text-slate-500 hover:text-slate-900 aria-pressed:bg-white aria-pressed:text-slate-900 aria-pressed:shadow-sm"
            >
              {hours}h
            </button>
          ))}
        </div>
      </div>
      <dl className="divide-y divide-slate-100 border-t border-slate-100">
        {rows.map((row, index) => {
          const local = index === 0;
          const name = /^[+-]/.test(row.zone)
            ? "Fixed offset"
            : (row.zone.split("/").pop()?.replaceAll("_", " ") ?? row.zone);
          const role = local
            ? "Your time"
            : row.zone === source
              ? "Input"
              : row.zone === target
                ? "Target"
                : null;
          const offset = row.offset
            .replace(/^([+-])0/, "$1")
            .replace(/:00$/, "")
            .replace("-", "−");
          const clock = use12Hour ? row.hint : row.copy;
          return (
            <div
              key={row.zone}
              className={cn(
                "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 py-2.5 pl-4 pr-2 sm:pl-6 sm:pr-4",
                local && "bg-indigo-50/70 py-3.5",
                precise && "max-sm:grid-cols-1 max-sm:gap-0",
              )}
            >
              <dt
                className={cn(
                  "grid min-w-0 items-center gap-0.5 sm:grid-cols-[minmax(0,1fr)_6rem]",
                  precise && "max-sm:flex max-sm:flex-wrap max-sm:gap-x-2",
                )}
              >
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span
                    title={row.zone}
                    className={cn(
                      "min-w-0 break-words text-base font-medium text-slate-900",
                      local && "font-semibold text-indigo-900",
                    )}
                  >
                    {name}
                  </span>
                  {role && (
                    <span
                      className={cn(
                        "rounded-md px-2 py-0.5 text-xs font-medium",
                        local
                          ? "bg-indigo-100 text-indigo-700"
                          : "bg-slate-100 text-slate-600",
                      )}
                    >
                      {role}
                    </span>
                  )}
                </span>
                <span className="text-xs tabular-nums text-slate-500 sm:text-sm">
                  UTC{offset}
                </span>
              </dt>
              <dd className="flex min-w-0 items-center justify-between gap-1 sm:gap-4">
                <div
                  className={cn(
                    "flex min-w-0 flex-col-reverse items-end text-right sm:w-56 sm:flex-row sm:items-center sm:justify-end sm:gap-3",
                    precise &&
                      "max-sm:items-start sm:w-64 sm:flex-col-reverse sm:items-end sm:gap-0",
                  )}
                >
                  {!date.equals(row.date) && (
                    <span className="whitespace-nowrap text-xs font-medium text-indigo-700">
                      {row.date.toLocaleString("en-GB", {
                        weekday: "short",
                        day: "numeric",
                        month: "short",
                      })}
                    </span>
                  )}
                  <span
                    className={cn(
                      "break-words text-xl font-semibold tabular-nums tracking-tight text-slate-900",
                      local && "text-2xl text-indigo-700",
                      precise && "text-base sm:text-lg",
                    )}
                  >
                    {clock}
                  </span>
                </div>
                <TimeCopy
                  name={name}
                  clock={clock}
                  full={row.value.replace(row.copy, clock)}
                />
              </dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}
