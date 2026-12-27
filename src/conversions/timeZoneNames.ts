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
    "us/pacific",
    "pacific",
    "pacific time",
    "la",
    "san francisco",
    "seattle",
  ],
  "America/Denver": ["mt", "us/mountain", "mountain", "mountain time"],
  "America/Chicago": ["ct", "us/central", "central", "central time"],
  "America/New_York": [
    "et",
    "us/eastern",
    "eastern",
    "eastern time",
    "nyc",
    "boston",
    "washington dc",
  ],
  "America/Anchorage": ["akt", "alaska time"],
  "America/Halifax": ["atlantic time"],
  "Europe/London": ["uk", "uk time", "british time"],
  "Europe/Amsterdam": ["netherlands"],
  "America/Sao_Paulo": [],
  "America/St_Johns": [],
  "Europe/Zurich": [],
  "Europe/Paris": [],
  "Europe/Berlin": [],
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
  "+01:00": [
    "cet",
    "central european time",
    "bst",
    "british summer time",
    "wat",
  ],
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

// Engines expose different generations of IANA names. Index both spellings
// under the identifier supported by this runtime.
const renamed = [
  ["Europe/Kiev", "Europe/Kyiv"],
  ["Asia/Rangoon", "Asia/Yangon"],
  ["Asia/Saigon", "Asia/Ho_Chi_Minh"],
  ["America/Godthab", "America/Nuuk"],
  ["Asia/Calcutta", "Asia/Kolkata"],
  ["Asia/Katmandu", "Asia/Kathmandu"],
  ["Etc/UTC", "UTC"],
  ["Etc/GMT", "UTC"],
];
const key = (name: string) =>
  name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\p{Diacritic}'’]/gu, "")
    .replace(/_/g, " ");
const zones = new Map<string, string>();
function indexZone(name: string, id: string) {
  zones.set(key(name), id);
  zones.set(key(name.slice(name.lastIndexOf("/") + 1)), id);
}
for (const id of Intl.supportedValuesOf?.("timeZone") ?? []) {
  indexZone(id, id);
}
for (const [legacy, modern] of renamed) {
  const id =
    zones.has(key(legacy)) && !zones.has(key(modern)) ? legacy : modern;
  indexZone(legacy, id);
  indexZone(modern, id);
}
for (const [id, names] of Object.entries(aliases)) {
  const zone = zones.get(key(id)) ?? id;
  if (id.includes("/")) indexZone(id, zone);
  for (const name of names) zones.set(name, zone);
}

export function canonicalZone(id: string) {
  return zones.get(key(id)) ?? id;
}

export function localZone() {
  return canonicalZone(Temporal.Now.timeZoneId());
}

export function parseZone(raw: string): string | undefined {
  const name = key(
    raw
      .trim()
      .replace(/^\((.+)\)$/, "$1")
      .replace(/([a-z])\./gi, "$1"),
  );
  if (name === "local" || name === "my time") return localZone();

  const offset = name.match(
    /^(?:utc|gmt)?\s*([+-])\s*(\d{1,2})(?::?(\d{2})|(\.25|\.50?|\.75))?$/,
  );
  if (offset) {
    const [, sign, hour, minutes, fraction] = offset;
    const minute = fraction ? String(Number(fraction) * 60) : (minutes ?? "00");
    const limit = sign === "-" ? 12 : 14;
    if (Number(minute) > 59 || Number(hour) * 60 + Number(minute) > limit * 60)
      return;
    if (Number(hour) === 0 && minute === "00") return "UTC";
    return `${sign}${hour.padStart(2, "0")}:${minute}`;
  }

  const zone = zones.get(name) ?? zones.get(name.replace(/ time$/, ""));
  if (zone) return zone;
  // Accept IANA links omitted from supportedValuesOf, e.g. US/Pacific.
  if (name.includes("/")) {
    return new Intl.DateTimeFormat("en", {
      timeZone: name.replaceAll(" ", "_"),
    }).resolvedOptions().timeZone;
  }
}
