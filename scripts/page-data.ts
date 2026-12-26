import { TimelineItemTypes } from "../src/types/timeline-item-type/index.ts";

// What the type check can't see in src/assets/data/*.json, because the pages
// cast it with `as`. scripts/page-data.test.ts runs these on the real files.

type Fields = Record<string, unknown>;

const PATHS: readonly unknown[] = ["Flight", "Land", "Sea"];
const TRAVEL_FIELDS = ["title", "subtitle", "locations", "arcs", "globe_config"];
const JOURNEY_FIELDS = ["title", "subtitle", "timeline"];
const CITY_FIELDS = ["id", "city_name", "description", "color", "lat", "lng"];
const ARC_FIELDS = ["startCity", "endCity", "path"];
const YEAR_FIELDS = ["category", "year"];
const ENTRY_FIELDS = ["category", "title", "subtitle", "details", "timestamp", "type", "infolink", "highlights"];
const HIGHLIGHT_FIELDS = ["title", "subtitle"];

const unknownFields = (item: object, allowed: readonly string[]): string[] =>
  Object.keys(item)
    .filter((key) => !allowed.includes(key))
    .map((key) => `unknown field "${key}"`);

const within = (value: unknown, limit: number): boolean =>
  typeof value === "number" && Math.abs(value) <= limit;

const isText = (value: unknown): value is string => typeof value === "string" && value.trim() !== "";

const isOptionalText = (value: unknown): boolean => value === undefined || value === null || typeof value === "string";

const isObject = (value: unknown): value is Fields =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const listOf = (value: unknown): Fields[] => (Array.isArray(value) ? value : []);

const pageProblems = (page: Fields, allowed: readonly string[], lists: readonly string[]): string[] => [
  ...unknownFields(page, allowed),
  // The browser tests look for this title, and a blank one would match any heading.
  ...(isText(page.title) ? [] : ["title is missing"]),
  ...(typeof page.subtitle === "string" ? [] : ["subtitle is missing"]),
  ...lists.filter((key) => !Array.isArray(page[key])).map((key) => `${key} is missing or not a list`),
];

const globeProblems = (config: unknown): string[] => {
  if (!isObject(config)) return ["globe_config is missing"];
  const problems = ["atmosphere_altitude", "animation_duration"]
    .filter((key) => typeof config[key] !== "number")
    .map((key) => `globe_config: ${key} must be a number`);
  const view = config.initial_point_of_view;
  if (!isObject(view) || !within(view.lat, 90) || !within(view.lng, 180) || typeof view.altitude !== "number") {
    problems.push("globe_config: initial_point_of_view needs a lat, lng and altitude in range");
  }
  return problems;
};

const cityProblems = (city: Fields): string[] => {
  const problems = unknownFields(city, CITY_FIELDS);
  if (!isText(city.id) || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(city.id)) {
    problems.push("id must be lower case letters, digits and hyphens");
  }
  if (!isText(city.city_name) || city.city_name !== city.city_name.trim()) {
    problems.push("city_name is missing or has a space at an end");
  }
  if (typeof city.description !== "string") problems.push("description is missing (it may be empty)");
  if (typeof city.color !== "string" || !/^#[0-9a-f]{6}$/i.test(city.color)) {
    problems.push("color must be # and six hex digits");
  }
  if (!within(city.lat, 90)) problems.push("lat must be a number from -90 to 90");
  if (!within(city.lng, 180)) problems.push("lng must be a number from -180 to 180");
  return problems;
};

export const travelProblems = (data: object): string[] => {
  const page = data as Fields;
  const problems = [...pageProblems(page, TRAVEL_FIELDS, ["locations", "arcs"]), ...globeProblems(page.globe_config)];
  const ids = new Set<unknown>();
  const names = new Set<unknown>();
  for (const city of listOf(page.locations)) {
    const label = `city ${String(city.city_name ?? city.id)}`;
    problems.push(...cityProblems(city).map((problem) => `${label}: ${problem}`));
    if (ids.has(city.id)) problems.push(`${label}: repeated id "${String(city.id)}"`);
    if (names.has(city.city_name)) problems.push(`${label}: repeated city_name`);
    ids.add(city.id);
    names.add(city.city_name);
  }

  const arcs = new Set<string>();
  for (const arc of listOf(page.arcs)) {
    const label = `arc ${String(arc.startCity)} to ${String(arc.endCity)}`;
    problems.push(...unknownFields(arc, ARC_FIELDS).map((problem) => `${label}: ${problem}`));
    // The globe drops an arc whose city it can't find, without an error.
    for (const name of new Set([arc.startCity, arc.endCity])) {
      if (!names.has(name)) problems.push(`${label}: "${String(name)}" is not a listed city_name`);
    }
    if (arc.startCity === arc.endCity) problems.push(`${label}: goes from a city to itself`);
    if (!PATHS.includes(arc.path)) problems.push(`${label}: path "${String(arc.path)}" is not one of ${PATHS.join(", ")}`);
    const key = JSON.stringify([arc.startCity, arc.endCity, arc.path]);
    if (arcs.has(key)) problems.push(`${label}: repeated`);
    arcs.add(key);
  }
  return problems;
};

const entryProblems = (entry: Fields, inPublic: (path: string) => boolean): string[] => {
  if (entry.category === "year-stamp") {
    const problems = unknownFields(entry, YEAR_FIELDS);
    if (typeof entry.year !== "string" || !/^(\d{4}|Now)$/.test(entry.year)) {
      problems.push(`year "${String(entry.year)}" is not four digits or "Now"`);
    }
    return problems;
  }
  if (entry.category !== "normal") {
    return [`category "${String(entry.category)}" is not "normal" or "year-stamp"`];
  }
  const problems = unknownFields(entry, ENTRY_FIELDS);
  if (!isText(entry.title)) problems.push("title is missing");
  if (!(TimelineItemTypes as unknown[]).includes(entry.type)) {
    problems.push(`type "${String(entry.type)}" is not one of ${TimelineItemTypes.join(", ")}`);
  }
  for (const key of ["subtitle", "details", "timestamp"]) {
    if (!isOptionalText(entry[key])) problems.push(`${key} must be text`);
  }
  const link = entry.infolink ?? undefined;
  if (link !== undefined && !(typeof link === "string" && (/^https?:\/\//.test(link) || (/^\/(?!\/)/.test(link) && !link.includes("..") && inPublic(link))))) {
    problems.push(`infolink "${String(link)}" is not a web address, or a file in public/ whose path starts with /`);
  }
  if (!Array.isArray(entry.highlights ?? [])) problems.push("highlights must be a list");
  for (const highlight of listOf(entry.highlights)) {
    const unknown = unknownFields(highlight, HIGHLIGHT_FIELDS);
    problems.push(...unknown.map((problem) => `highlight: ${problem}`));
    const texts = [highlight.title, highlight.subtitle];
    if (unknown.length === 0 && (!texts.every(isOptionalText) || !texts.some(isText))) {
      problems.push("highlight needs a title or subtitle, as text");
    }
  }
  return problems;
};

/** `inPublic` says whether a path such as "/pdf/cv.pdf" is a file in public/. */
export const journeyProblems = (data: object, inPublic: (path: string) => boolean): string[] => {
  const page = data as Fields;
  return [
    ...pageProblems(page, JOURNEY_FIELDS, ["timeline"]),
    ...listOf(page.timeline).flatMap((entry, index) => {
      const label = `entry ${index + 1} (${String(entry.title || entry.year || "untitled")})`;
      return entryProblems(entry, inPublic).map((problem) => `${label}: ${problem}`);
    }),
  ];
};
