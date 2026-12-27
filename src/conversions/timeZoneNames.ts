import { Temporal } from "temporal-polyfill";

// Regional names follow the calendar. Explicit standard/daylight names
// denote a fixed offset, even outside that region's usual season.
const aliases: Record<string, string[]> = {
  UTC: [
    "utc",
    "gmt",
    "z",
    "zulu",
    "coordinated universal time",
    "greenwich mean time",
  ],
  "America/Los_Angeles": [
    "pt",
    "pacific",
    "pacific time",
    "la",
    "san francisco",
    "seattle",
  ],
  "America/Denver": ["mt", "mountain", "mountain time"],
  "America/Chicago": ["ct", "central", "central time"],
  "America/New_York": [
    "et",
    "eastern",
    "eastern time",
    "nyc",
    "boston",
    "washington dc",
  ],
  "America/Anchorage": ["akt", "alaska time"],
  "America/Halifax": ["at", "atlantic time"],
  "Europe/London": ["uk", "uk time", "british time"],
  "Europe/Amsterdam": ["netherlands", "central european time"],
  "Asia/Kolkata": [
    "ist",
    "india",
    "india standard time",
    "mumbai",
    "delhi",
    "kolkata",
  ],
  "Asia/Kathmandu": ["npt", "kathmandu"],
  "Asia/Shanghai": ["china", "china standard time", "beijing"],
  "Asia/Tokyo": ["jst", "japan", "japan standard time"],
  "Asia/Seoul": ["kst", "korea standard time"],
  "Asia/Singapore": ["sgt", "singapore time"],
  "Asia/Hong_Kong": ["hkt"],
  "Australia/Sydney": ["aet", "australian eastern time"],
  "Pacific/Auckland": ["nz", "new zealand"],
  "-10:00": ["hst"],
  "-09:00": ["akst"],
  "-08:00": ["pst", "pacific standard time", "akdt"],
  "-07:00": ["pdt", "pacific daylight time", "mst", "mountain standard time"],
  "-06:00": ["mdt", "mountain daylight time", "cst", "central standard time"],
  "-05:00": ["cdt", "central daylight time", "est", "eastern standard time"],
  "-04:00": ["edt", "eastern daylight time", "ast"],
  "-03:00": ["adt", "brt"],
  "+01:00": ["cet", "bst", "british summer time", "wat"],
  "+02:00": ["cest", "central european summer time", "eet", "sast", "cat"],
  "+03:00": ["eest", "msk", "eat"],
  "+04:00": ["gst"],
  "+05:00": ["pkt"],
  "+07:00": ["ict"],
  "+08:00": ["awst", "pht"],
  "+09:30": ["acst"],
  "+10:00": ["aest"],
  "+10:30": ["acdt"],
  "+11:00": ["aedt"],
  "+12:00": ["nzst"],
  "+13:00": ["nzdt"],
};

const key = (name: string) => name.toLowerCase().replace(/_/g, " ");
const zones = new Map<string, string>();
for (const id of Intl.supportedValuesOf?.("timeZone") ?? []) {
  zones.set(key(id), id);
  zones.set(key(id.slice(id.lastIndexOf("/") + 1)), id);
}
for (const [id, names] of Object.entries(aliases)) {
  for (const name of names) zones.set(name, id);
}

export function parseZone(raw: string): string | undefined {
  const name = key(
    raw
      .trim()
      .replace(/^\((.+)\)$/, "$1")
      .replace(/([a-z])\./gi, "$1"),
  );
  if (name === "local" || name === "my time") return Temporal.Now.timeZoneId();

  const offset = name.match(
    /^(?:utc|gmt)?\s*([+-])\s*(\d{1,2})(?::?(\d{2})|(\.25|\.50?|\.75))?$/,
  );
  if (offset) {
    const [, sign, hour, minutes, fraction] = offset;
    const minute = fraction ? String(Number(fraction) * 60) : (minutes ?? "00");
    if (Number(hour) > 23 || Number(minute) > 59) return;
    if (Number(hour) === 0 && minute === "00") return "UTC";
    return `${sign}${hour.padStart(2, "0")}:${minute}`;
  }

  const zone = zones.get(name);
  if (zone) return zone;
  // Accept IANA links omitted from supportedValuesOf, e.g. US/Pacific.
  if (name.includes("/")) {
    return new Intl.DateTimeFormat("en", {
      timeZone: name.replaceAll(" ", "_"),
    }).resolvedOptions().timeZone;
  }
}
