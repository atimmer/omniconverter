import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Temporal } from "temporal-polyfill";
import timeZone from "../timeZone";

function convert(raw: string) {
  const detection = timeZone.detect(raw);
  if (!detection) throw new Error(`Failed to detect ${raw}`);
  const result = timeZone.convert(detection, raw);
  if (!result) throw new Error(`Failed to convert ${raw}`);
  return result;
}

const utc = (raw: string) =>
  convert(raw).rows.find((row) => row.label.endsWith("UTC"))?.value;

describe("time zones", () => {
  it("groups times under the source date and identifies day changes", () => {
    const { rowsView } = convert("2026-12-28 9am PT to Tokyo");
    const html = renderToStaticMarkup(rowsView);
    const visible = html.replace(/<[^>]*>/g, " ");
    expect(visible.match(/28 Dec 2026/g)).toHaveLength(1);
    expect(visible).toContain("Your time");
    expect(visible).toContain("Los Angeles");
    expect(visible).not.toContain("America/Los_Angeles");
    expect(visible).toMatch(/Tokyo.*29 Dec.*02:00/);
    expect(visible).not.toContain("Copy with date");
    expect(html).toContain('aria-label="Copy Tokyo time"');
  });

  it("uses today's date in the source zone and shows the browser's zone first", () => {
    const source = Temporal.Now.plainDateISO(
      "America/Los_Angeles",
    ).toZonedDateTime({
      timeZone: "America/Los_Angeles",
      plainTime: "09:00",
    });
    const local = source.withTimeZone(Temporal.Now.timeZoneId());
    const { rows } = convert("9am pt");
    expect(rows[0].label).toBe(`Your time · ${local.timeZoneId}`);
    expect(rows[0].value).toBe(
      `${local.toPlainDate().toString()} ${local.toPlainTime().toString({ smallestUnit: "minute" })} UTC${local.offset}`,
    );
    expect(
      rows.filter((row) => row.label.endsWith(local.timeZoneId)),
    ).toHaveLength(1);
  });

  it.each([
    "9am pt",
    "at 9am PT",
    "9 am pt?",
    "9 AM Los Angeles time",
    "9AMPT",
    "09:00 PT",
    "9:00 a.m. (PT)",
    "9 AM Pacific Time",
    "9:00 Pacific",
    "9:00 in Los Angeles",
    "PT 9am",
    "Pacific Time at 9 am",
    "0900 PDT",
    "09h00 PT",
    "9:00am, US/Pacific",
    "9:00 am pt → UTC",
    "9am, P.T. -> UTC",
    "9AM Pacific Time to my time",
    "09:00 America/Los Angeles",
    "9:00 AM   (GMT -07:00)",
    "9.00 a.m. p.d.t.",
    "9am America/Los_Angeles",
    "9am UTC−7",
    "9am GMT-0700",
    "09:00-07:00",
    "09:00 Pacific Daylight Time",
  ])("recognizes %s", (clock) => {
    expect(utc(`2026-07-01 ${clock}`)).toBe("2026-07-01 16:00 UTC+00:00");
  });

  it.each([
    ["2026-03-16", "17:00 UTC+01:00"],
    ["2026-07-01", "18:00 UTC+02:00"],
    ["2026-10-28", "17:00 UTC+01:00"],
    ["2026-12-27", "18:00 UTC+01:00"],
  ])("converts 9am PT to Amsterdam on %s", (date, expected) => {
    const { rows } = convert(`${date} 9am pt to Amsterdam`);
    const target = rows.find((row) => row.label.endsWith("Europe/Amsterdam"));
    expect(target?.value).toBe(`${date} ${expected}`);
  });

  it("applies regional daylight saving rules independently", () => {
    expect(utc("2026-01-15 9am PT")).toBe("2026-01-15 17:00 UTC+00:00");
    expect(utc("2026-07-15 9am PST")).toBe("2026-07-15 17:00 UTC+00:00");
    expect(utc("2026-01-15 9am PDT")).toBe("2026-01-15 16:00 UTC+00:00");
    const { rows } = convert("2026-03-16 3pm New York to Amsterdam");
    const target = rows.find((row) => row.label.endsWith("Europe/Amsterdam"));
    expect(target?.value).toBe("2026-03-16 20:00 UTC+01:00");
    expect(target?.copy).toBe("20:00");
    expect(target?.hint).toContain("8:00 PM");
    expect(rows[0].label).toStartWith("Your time");
    expect(rows.indexOf(target!)).toBeLessThan(2);
  });

  it.each([
    ["2026-07-01T22:30:45.123-04:00", "2026-07-02 02:30:45.123"],
    ["July 1, 2026 at 9:05am PT", "2026-07-01 16:05"],
    ["9pm London on 1 Jul 2026", "2026-07-01 20:00"],
    ["2026-07-01 10:45:30 pm CT", "2026-07-02 03:45:30"],
    ["2026-07-01 09:00 UTC+5.5", "2026-07-01 03:30"],
    ["2026-07-01 09:00 GMT+5.75", "2026-07-01 03:15"],
    ["2026-07-01 09:00 UTC+0545", "2026-07-01 03:15"],
    ["Wed, 01 Jul 2026 09:00:00 GMT", "2026-07-01 09:00"],
    ["2026-07-01T09:00:00+02:00[Europe/Amsterdam]", "2026-07-01 07:00"],
    ["2026-07-01 9am Central European Time", "2026-07-01 08:00"],
    ["2026-07-01 9am Tokyo time", "2026-07-01 00:00"],
    ["PT 2026-07-01T09:00", "2026-07-01 16:00"],
    ["2026-07-01 14h CET", "2026-07-01 13:00"],
    ["Jul. 1, 2026 9am São Paulo", "2026-07-01 12:00"],
    ["Sept 1, 2026 9am Zürich", "2026-09-01 07:00"],
    ["2026-07-01 9am St. John’s", "2026-07-01 11:30"],
    ["2026-07-01 9am Atlantic Time", "2026-07-01 12:00"],
    ["2026-07-01T09:00Z", "2026-07-01 09:00"],
    ["2026-07-01 midnight JST", "2026-06-30 15:00"],
    ["2026-07-01 noon IST", "2026-07-01 06:30"],
    ["2026-07-01 12am Asia/Kathmandu", "2026-06-30 18:15"],
    ["2026-07-01 12:15 pm GMT+5:30", "2026-07-01 06:45"],
    ["2026-07-01 11:15 PM ET in UTC", "2026-07-02 03:15"],
    ["9:30 p.m. London on 2026-07-01", "2026-07-01 20:30"],
  ])("converts %s with the correct date and precision", (input, expected) => {
    expect(utc(input)).toBe(`${expected} UTC+00:00`);
  });

  it.each(["July 1 9am PT", "July 1 0900 PT", "9am PT on 1 Jul."])(
    "uses the source year for %s",
    (raw) => {
      const year = Temporal.Now.plainDateISO("America/Los_Angeles").year;
      expect(utc(raw)).toBe(`${year}-07-01 16:00 UTC+00:00`);
    },
  );

  it("resolves relative dates in the source zone", () => {
    const tomorrow = Temporal.Now.plainDateISO("Asia/Tokyo").add({ days: 1 });
    expect(utc("tomorrow at noon JST")).toBe(
      `${tomorrow.toString()} 03:00 UTC+00:00`,
    );
  });

  it("interprets an omitted source as local when a target is specified", () => {
    const { rows } = convert("2026-01-15 9am to Tokyo");
    expect(rows[0].copy).toBe("09:00");
    expect(rows.some((row) => row.label.endsWith("Asia/Tokyo"))).toBe(true);
  });

  it.each([
    ["Kiev", "Kyiv"],
    ["Rangoon", "Yangon"],
    ["Saigon", "Ho Chi Minh"],
    ["Godthab", "Nuuk"],
    ["Calcutta", "Kolkata"],
  ])("recognizes both %s and %s", (legacy, modern) => {
    expect(utc(`2026-07-01 9am ${legacy}`)).toBe(
      utc(`2026-07-01 9am ${modern}`),
    );
  });

  it("deduplicates equivalent time zone names", () => {
    expect(
      convert("9am US/Pacific").rows.filter((row) =>
        /US\/Pacific|Los_Angeles/.test(row.label),
      ),
    ).toHaveLength(1);
    const { rows } = convert("9am Asia/Calcutta to Asia/Kolkata");
    expect(
      rows.filter((row) => /Calcutta|Kolkata/.test(row.label)),
    ).toHaveLength(1);
    expect(
      convert("9am Etc/UTC").rows.filter((row) => row.label.endsWith("UTC")),
    ).toHaveLength(1);
  });

  it("explains nonexistent and ambiguous times", () => {
    expect(convert("2026-03-08 02:30 PT").highlight).toContain(
      "does not exist",
    );
    expect(convert("2026-11-01 01:30 PT").highlight).toContain("occurs twice");
  });

  it.each([
    "9 pt",
    "9am",
    "21:45",
    "90m",
    "100 USD",
    "9am unknown",
    "2024-07",
    "9:00 + 2",
    "1000+5",
    "1000+1000",
    "9am at",
    "at 9am",
    "2026-07-01 9:00 – 10:00",
    "2026-07-01 9:00 - 10:00",
    "09:00-17:00",
    "09:00-10:00",
    "1000-2000",
    "9am UTC+14:30",
    "9am UTC-13",
    "2026-07-01T09:00:00+01:00[Europe/Amsterdam]",
    "9am PT to nowhere",
    "25:00 UTC",
    "13pm ET",
    "12:60 PT",
    "2026-02-29 9am PT",
    "10am UTC+25",
    "10am +05:60",
    "9am Europe/Fake",
    "February 30, 2026 9am ET",
    "9am UTC+1.9",
    "9:00:60 CET",
    "9:00am ET to UTC to JST",
  ])("rejects %s", (input) => {
    expect(timeZone.detect(input)).toBeNull();
  });
});
