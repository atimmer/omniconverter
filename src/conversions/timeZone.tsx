import React from "react";
import TimeZoneResults from "../components/TimeZoneResults";
import { Temporal } from "temporal-polyfill";
import { parseClockTime } from "./time";
import { canonicalZone, localZone, parseZone } from "./timeZoneNames";
import type { ConversionModule, Detection } from "./types";

type ZonedInput =
  | { time: Temporal.ZonedDateTime; target?: string }
  | { message: string };

// A clock marker distinguishes "9am PT" from "9 pt" (pints).
const CLOCK =
  /(?:^| )(?<time>noon|midnight|\d{4}|\d{1,2}(?:[:.h]\d{2}|h)?)(?::(?<seconds>[0-5]\d(?:\.\d{1,9})?))?(?<period>[ap]\.?m\.?| [ap]\.?m\b\.?)?/;
const months =
  "january february march april may june july august september october november december".split(
    " ",
  );

const monthName = `(?:${months.map((m) => m + "|" + m.slice(0, 3)).join("|")}|sept)\\.?`;
const monthDay = `(?:${monthName} \\d{1,2}|\\d{1,2} ${monthName})`;
const DATE = new RegExp(
  String.raw`(?:^| )(?:on )?(\d{4}-\d{2}-\d{2}|today|tomorrow|yesterday|${monthDay}(?: [12]\d{3})?)(?:t(?=\d)|(?= |$))`,
);

function parseTime({ time, period = "", seconds }: Record<string, string>) {
  if (time === "noon" || time === "midnight") {
    return period || seconds
      ? null
      : Temporal.PlainTime.from(time === "noon" ? "12:00" : "00:00");
  }
  const normalized = time
    .replace(/h$/, ":00")
    .replace(/[.h]/, ":")
    .replace(/^(\d{2})(\d{2})$/, "$1:$2");
  const parsed = parseClockTime(normalized + period);
  if (!parsed) return null;
  const hourMinute = new Temporal.PlainTime(parsed.hour24, parsed.minute);
  return seconds
    ? hourMinute.add(Temporal.Duration.from(`PT${seconds}S`))
    : hourMinute;
}

function parseDay(date: string | undefined, source: string) {
  if (date?.includes("-")) return Temporal.PlainDate.from(date);
  if (date?.includes(" ")) {
    const [first, second, year] = date
      .replace(".", "")
      .replace(/\bsept\b/, "sep")
      .split(" ");
    const [name, day] = Number(first) ? [second, first] : [first, second];
    const month =
      months.findIndex((m) => name === m || name === m.slice(0, 3)) + 1;
    if (!month) return null;
    return Temporal.PlainDate.from(
      {
        year: year ? Number(year) : Temporal.Now.plainDateISO(source).year,
        month,
        day: Number(day),
      },
      { overflow: "reject" },
    );
  }
  const today = Temporal.Now.plainDateISO(source);
  if (date === "tomorrow") return today.add({ days: 1 });
  if (date === "yesterday") return today.subtract({ days: 1 });
  return today;
}

function parseInput(raw: string): ZonedInput | null {
  // Let Temporal verify the numeric offset against the supplied IANA zone.
  if (/^\d{4}-\d{2}-\d{2}T.*\]$/i.test(raw)) {
    return {
      time: Temporal.ZonedDateTime.from(raw, { disambiguation: "reject" }),
    };
  }

  let input = raw
    .toLowerCase()
    .replaceAll("−", "-")
    .replace(/[,\s]+/g, " ")
    .trim()
    .replace(/\?$/, "")
    .replace(/^at /, "");
  const date = DATE.exec(input);
  if (date) {
    input = input
      .replace(date[0], " ")
      .replace(/^(?:mon|tue|wed|thu|fri|sat|sun) /, "")
      .trim()
      .replace(/^at /, "");
  }

  const match = CLOCK.exec(input);
  if (!match?.groups) return null;
  const time = parseTime(match.groups);
  if (!time) return null;

  const before = input.slice(0, match.index).replace(/ at$/, "");
  const after = input.slice(match.index + match[0].length).trim();
  const [from, to, extra] = `${before} ${after}`
    .trim()
    .replace(/^in /, "")
    .split(/\s*(?:->|→|\bto\b|\bin\b)\s*/);
  if (extra !== undefined) return null;
  // Bare signs also occur in time ranges, year-months and arithmetic.
  if (/^[+-]/.test(from)) {
    if (!/^[+-]\d{2}:?\d{2}$/.test(from)) return null;
    if (!date && (from.startsWith("-") || /^\d{4}$/.test(match.groups.time)))
      return null;
  }
  const source = !from && to ? localZone() : parseZone(from);
  const target = to === undefined ? undefined : parseZone(to);
  if (!source || (to !== undefined && !target)) return null;

  const day = parseDay(date?.[1], source);
  if (!day) return null;
  const clock = day.toPlainDateTime(time);
  const earlier = clock.toZonedDateTime(source, { disambiguation: "earlier" });
  const later = clock.toZonedDateTime(source, { disambiguation: "later" });
  if (earlier.equals(later)) return { time: earlier, target };
  return {
    message: earlier.toPlainDateTime().equals(clock)
      ? `This time occurs twice in ${source}. Use UTC${earlier.offset} or UTC${later.offset} to choose one.`
      : `This time does not exist in ${source} because the clocks move forward. Choose a different time.`,
  };
}

function detect(raw: string): Detection | null {
  if (raw.length > 160) return null;
  try {
    const normalizedInput = parseInput(raw);
    if (!normalizedInput) return null;
    // Keep volume first for quantities like "2.50 pt" and "1000 pt".
    const looksLikePints = /^(?:\d{1,2}\.\d{2}|[12]\d{3})\s*pt\.?$/i.test(raw);
    const score = looksLikePints ? 0.78 : 0.94;
    return { score, normalizedInput };
  } catch (error) {
    if (error instanceof RangeError) return null;
    throw error;
  }
}

function toRow(time: Temporal.ZonedDateTime, local: boolean) {
  const zone = time.timeZoneId;
  const label = /^[+-]/.test(zone) ? `Fixed offset · UTC${zone}` : zone;
  const clock = time
    .toPlainTime()
    .toString()
    .replace(/^(\d{2}:\d{2}):00$/, "$1");
  const period = time.hour < 12 ? "AM" : "PM";
  const date = time.toPlainDate();
  return {
    label: local ? `Your time · ${label}` : label,
    value: `${date.toString()} ${clock} UTC${time.offset}`,
    copy: clock,
    zone,
    date,
    offset: time.offset,
    hint: `${time.hour % 12 || 12}${clock.slice(2)} ${period}`,
  };
}

export type TimeZoneRow = ReturnType<typeof toRow>;

const timeZone: ConversionModule = {
  id: "time-zone",
  label: "Time zone",
  detect,
  convert(detection) {
    const input = detection.normalizedInput as ZonedInput | undefined;
    if (!input) return null;
    if ("message" in input) return { rows: [], highlight: input.message };
    const { time, target } = input;
    const local = localZone();
    const defaults = target
      ? []
      : [
          "America/Los_Angeles",
          "America/New_York",
          "Europe/London",
          "Asia/Tokyo",
        ];
    const source = canonicalZone(time.timeZoneId);
    const zones = new Set([
      local,
      ...(target ? [target] : []),
      source,
      "UTC",
      ...defaults,
    ]);
    const rows = Array.from(zones, (zone) =>
      toRow(time.withTimeZone(zone), zone === local),
    );
    return {
      rows,
      rowsView: (
        <TimeZoneResults
          rows={rows}
          source={source}
          target={target}
          date={time.toPlainDate()}
        />
      ),
    };
  },
};

export default timeZone;
