import { Temporal } from "temporal-polyfill";
import { parseClockTime } from "./time";
import { parseZone } from "./timeZoneNames";
import type { ConversionModule, Detection, OutputRow } from "./types";

type ZonedInput = {
  clock: Temporal.PlainDateTime;
  source: string;
  target?: string;
};

// A clock marker distinguishes "9am PT" from "9 pt" (pints).
const CLOCK =
  /(?:^| )(?<time>noon|midnight|\d{4}|\d{1,2}(?:[:.h]\d{2})?)(?::(?<seconds>[0-5]\d(?:\.\d{1,9})?))?(?<period>[ap]\.?m\.?| [ap]\.?m\b\.?)?/;
const DATE =
  /(?:^| )(?:on )?(\d{4}-\d{2}-\d{2}|today|tomorrow|yesterday|(?:[a-z]+ \d{1,2}|\d{1,2} [a-z]+) \d{4})(?= |$|t\d)/;

function parseTime({ time, period = "", seconds }: Record<string, string>) {
  if (time === "noon" || time === "midnight") {
    return period || seconds
      ? null
      : Temporal.PlainTime.from(time === "noon" ? "12:00" : "00:00");
  }
  const normalized = time
    .replace(/[.h]/, ":")
    .replace(/^(\d{2})(\d{2})$/, "$1:$2");
  const parsed = parseClockTime(normalized + period);
  if (!parsed) return null;
  const hourMinute = new Temporal.PlainTime(parsed.hour24, parsed.minute);
  return seconds
    ? hourMinute.add(Temporal.Duration.from(`PT${seconds}S`))
    : hourMinute;
}

const months =
  "january february march april may june july august september october november december".split(
    " ",
  );

function parseDay(date: string | undefined, source: string) {
  if (date?.includes("-")) return Temporal.PlainDate.from(date);
  if (date?.includes(" ")) {
    const [first, second, year] = date.split(" ");
    const [name, day] = Number(first) ? [second, first] : [first, second];
    const month =
      months.findIndex((m) => name === m || name === m.slice(0, 3)) + 1;
    if (!month) return null;
    return Temporal.PlainDate.from(
      { year: Number(year), month, day: Number(day) },
      { overflow: "reject" },
    );
  }
  const today = Temporal.Now.plainDateISO(source);
  if (date === "tomorrow") return today.add({ days: 1 });
  if (date === "yesterday") return today.subtract({ days: 1 });
  return today;
}

function parseInput(raw: string): ZonedInput | null {
  let input = raw
    .toLowerCase()
    .replace(/[−–]/g, "-")
    .replace(/[,\s]+/g, " ")
    .trim();
  const date = DATE.exec(input);
  if (date) {
    input = input
      .replace(date[0], "")
      .trim()
      .replace(/^(at |t(?=\d))/, "");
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
  const source = !from && to ? Temporal.Now.timeZoneId() : parseZone(from);
  const target = to === undefined ? undefined : parseZone(to);
  if (!source || (to !== undefined && !target)) return null;

  const day = parseDay(date?.[1], source);
  return day ? { clock: day.toPlainDateTime(time), source, target } : null;
}

function detect(raw: string): Detection | null {
  if (raw.length > 160) return null;
  try {
    const normalizedInput = parseInput(raw);
    if (!normalizedInput) return null;
    // Keep volume first for ambiguous quantities like "1000 pt".
    const score = /^[1-2]\d{3}\s*pt\.?$/.test(raw) ? 0.78 : 0.94;
    return { score, normalizedInput };
  } catch (error) {
    if (error instanceof RangeError) return null;
    throw error;
  }
}

function toRow(time: Temporal.ZonedDateTime, local: boolean): OutputRow {
  const zone = time.timeZoneId;
  const label = /^[+-]/.test(zone) ? `UTC${zone}` : zone;
  const clock = time
    .toPlainTime()
    .toString()
    .replace(/^(\d{2}:\d{2}):00$/, "$1");
  const period = time.hour < 12 ? "AM" : "PM";
  const weekday = time
    .toPlainDate()
    .toLocaleString("en-US", { weekday: "long" });
  return {
    label: local ? `Your time · ${label}` : label,
    value: `${time.toPlainDate().toString()} ${clock} UTC${time.offset}`,
    copy: clock,
    hint: `${weekday} · ${time.hour % 12 || 12}${clock.slice(2)} ${period}`,
  };
}

const timeZone: ConversionModule = {
  id: "time-zone",
  label: "Time zone",
  detect,
  convert(detection) {
    const input = detection.normalizedInput as ZonedInput | undefined;
    if (!input) return null;
    const { clock, source, target } = input;
    const earlier = clock.toZonedDateTime(source, {
      disambiguation: "earlier",
    });
    const later = clock.toZonedDateTime(source, { disambiguation: "later" });
    if (!earlier.equals(later)) {
      return {
        rows: [],
        highlight: earlier.toPlainDateTime().equals(clock)
          ? `This time occurs twice in ${source}. Use UTC${earlier.offset} or UTC${later.offset} to choose one.`
          : `This time does not exist in ${source} because the clocks move forward. Choose a different time.`,
      };
    }

    const local = Temporal.Now.timeZoneId();
    const defaults = target
      ? []
      : [
          "America/Los_Angeles",
          "America/New_York",
          "Europe/London",
          "Asia/Tokyo",
        ];
    const zones = new Set([
      local,
      ...(target ? [target] : []),
      source,
      "UTC",
      ...defaults,
    ]);
    return {
      rows: Array.from(zones, (zone) =>
        toRow(earlier.withTimeZone(zone), zone === local),
      ),
    };
  },
};

export default timeZone;
