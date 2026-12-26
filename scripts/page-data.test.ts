// @vitest-environment node
import { statSync } from "node:fs";
import { describe, expect, it } from "vitest";
import journey from "../src/assets/data/journey-page.json";
import travel from "../src/assets/data/travel-page.json";
import { journeyProblems, travelProblems } from "./page-data";

const inPublic = (path: string) => statSync(`public${path}`, { throwIfNoEntry: false })?.isFile() ?? false;

// The pages cast this JSON with `as`, so nothing else notices a mistake in it.
describe("the site's page data", () => {
  it("travel-page.json has no problems", () => {
    expect(travelProblems(travel)).toEqual([]);
  });

  it("journey-page.json has no problems", () => {
    expect(journeyProblems(journey, inPublic)).toEqual([]);
  });
});

describe("travelProblems", () => {
  const city = (over: object = {}) => ({
    id: "london", city_name: "London", description: "", color: "#E62117", lat: 51.5, lng: -0.1, ...over,
  });
  const paris = city({ id: "paris", city_name: "Paris" });
  const arc = (over: object = {}) => ({ startCity: "London", endCity: "Paris", path: "Land", ...over });
  const page = {
    title: "Travel",
    subtitle: "",
    globe_config: {
      atmosphere_altitude: 0.1,
      initial_point_of_view: { lat: 51.5, lng: -0.1, altitude: 1.5 },
      animation_duration: 1500,
    },
  };
  const check = (locations: object[], arcs: object[] = [arc()]) => travelProblems({ ...page, locations, arcs });

  it("accepts good data", () => {
    expect(check([city(), paris])).toEqual([]);
    expect(check([city(), paris], [arc(), arc({ path: "Flight" })])).toEqual([]);
    expect(check([city(), paris], [arc(), arc({ startCity: "Paris", endCity: "London" })])).toEqual([]);
  });

  it.each([
    ["an arc to a city that isn't listed", [city(), paris], [arc({ endCity: "Pariss" })], /Pariss.*not a listed city/],
    ["an arc that uses an id", [city(), paris], [arc({ startCity: "london" })], /london.*not a listed city/],
    ["an arc to itself", [city(), paris], [arc({ endCity: "London" })], /itself/],
    ["a repeated arc", [city(), paris], [arc(), arc()], /repeated/],
    ["an unknown path type", [city(), paris], [arc({ path: "Train" })], /path "Train"/],
    ["a misspelt arc field", [city(), paris], [{ ...arc(), colour: "red" }], /unknown field "colour"/],
    ["a repeated id", [city(), city({ city_name: "Paris" })], [arc()], /repeated id/],
    ["a repeated city name", [city(), paris, city({ id: "london-2" })], [arc()], /repeated city_name/],
    ["an id with capitals or accents", [city({ id: "Malmö" }), paris], [arc()], /id/],
    ["swapped coordinates", [city({ lat: 114.17, lng: 22.32 }), paris], [arc()], /lat/],
    ["a coordinate that isn't a number", [city({ lng: "0.1" }), paris], [arc()], /lng/],
    ["a longitude out of range", [city({ lng: 181 }), paris], [arc()], /lng/],
    ["a missing id", [city({ id: undefined }), paris], [arc()], /id/],
    ["a city name with a stray space", [city(), paris, city({ id: "rome", city_name: "Rome " })], [arc()], /city_name/],
    ["a missing city name", [city(), paris, city({ id: "rome", city_name: undefined })], [arc()], /city_name/],
    ["a colour that isn't six hex digits", [city({ color: "red" }), paris], [arc()], /color/],
    ["a missing description", [city({ description: undefined }), paris], [arc()], /description/],
    ["a misspelt field", [city({ colour: "#E62117" }), paris], [arc()], /unknown field "colour"/],
  ])("finds %s", (_, locations, arcs, message) => {
    const problems = check(locations, arcs);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(message);
  });

  const good = { ...page, locations: [city(), paris], arcs: [arc()] };
  it.each([
    ["a misspelt page field", { ...good, subtitel: "" }, /unknown field "subtitel"/],
    ["missing arcs", { ...good, arcs: undefined }, /arcs/],
    ["missing locations", { ...good, locations: undefined, arcs: [] }, /locations/],
    ["a missing title", { ...good, title: undefined }, /title/],
    ["a blank title", { ...good, title: " " }, /title/],
    ["a missing subtitle", { ...good, subtitle: undefined }, /subtitle/],
    ["a missing globe_config", { ...good, globe_config: undefined }, /globe_config/],
    ["a globe_config number that is text", { ...good, globe_config: { ...page.globe_config, animation_duration: "1500" } }, /animation_duration/],
    ["a missing globe_config number", { ...good, globe_config: { ...page.globe_config, atmosphere_altitude: undefined } }, /atmosphere_altitude/],
    ["a start view out of range", { ...good, globe_config: { ...page.globe_config, initial_point_of_view: { lat: 114, lng: 22, altitude: 1.5 } } }, /initial_point_of_view/],
  ])("finds %s", (_, data, message) => {
    const problems = travelProblems(data);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(message);
  });
});

describe("journeyProblems", () => {
  const entry = (over: object = {}) => ({ category: "normal", title: "A job", type: "Work", ...over });
  const check = (item: object) => journeyProblems({ title: "Journey", subtitle: "", timeline: [item] }, (path) => path === "/pdf/cv.pdf");

  it.each([
    ["a plain entry", entry()],
    ["a year", { category: "year-stamp", year: "2024" }],
    ["Now", { category: "year-stamp", year: "Now" }],
    ["empty optional fields", entry({ details: null, infolink: null, highlights: null })],
    ["a web link", entry({ infolink: "https://example.com" })],
    ["a file in public/", entry({ infolink: "/pdf/cv.pdf" })],
    ["highlights", entry({ highlights: [{ title: "a", subtitle: "b" }] })],
  ])("accepts %s", (_, item) => {
    expect(check(item)).toEqual([]);
  });

  it.each([
    ["an unknown category", entry({ category: "Normal" }), /category "Normal"/],
    ["an unknown type", entry({ type: "Job" }), /type "Job"/],
    ["a missing title", entry({ title: "" }), /title/],
    ["a misspelt field", entry({ highlight: [] }), /unknown field "highlight"/],
    ["a misspelt highlight field", entry({ highlights: [{ titel: "a" }] }), /unknown field "titel"/],
    ["a bad year", { category: "year-stamp", year: "24" }, /year "24"/],
    ["a link to a missing file", entry({ infolink: "/pdf/gone.pdf" }), /pdf\/gone\.pdf/],
    // Opened at /journey/, a relative link points inside /journey/.
    ["a relative link", entry({ infolink: "pdf/cv.pdf" }), /starts with \//],
    ["text that isn't text", entry({ subtitle: {} }), /subtitle/],
    ["highlights that aren't a list", entry({ highlights: {} }), /highlights/],
    ["an empty highlight", entry({ highlights: [{}] }), /highlight/],
    ["a misspelt year field", { category: "year-stamp", year: "2024", yaer: "2024" }, /unknown field "yaer"/],
    ["a year with more after Now", { category: "year-stamp", year: "Nowish" }, /year/],
    ["a script link", entry({ infolink: "javascript:alert(1)" }), /javascript/],
  ])("finds %s", (_, item, message) => {
    const problems = check(item);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(message);
  });

  it.each(["pdf/cv.pdf", "//pdf/cv.pdf", "/../package.json"])("refuses the link %s even if a file is there", (infolink) => {
    const data = { title: "Journey", subtitle: "", timeline: [entry({ infolink })] };
    expect(journeyProblems(data, () => true)).toEqual([expect.stringContaining("infolink")]);
  });

  it("finds a misspelt page field and a missing timeline", () => {
    const problems = journeyProblems({ title: "Journey", subtitle: "", timelines: [] }, () => true);
    expect(problems).toEqual([expect.stringMatching(/"timelines"/), expect.stringMatching(/timeline is missing/)]);
  });
});
