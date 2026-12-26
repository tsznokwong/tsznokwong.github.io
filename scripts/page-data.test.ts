// @vitest-environment node
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import journey from "../src/assets/data/journey-page.json";
import travel from "../src/assets/data/travel-page.json";
import { journeyProblems, travelProblems } from "./page-data";

const inPublic = (path: string) => existsSync(`public/${path}`);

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
  const check = (locations: object[], arcs: object[] = [arc()]) => travelProblems({ locations, arcs });

  it("accepts good data", () => {
    expect(check([city(), paris])).toEqual([]);
    expect(travelProblems({ locations: [city()] })).toEqual([]);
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
    ["a colour that isn't six hex digits", [city({ color: "red" }), paris], [arc()], /color/],
    ["a missing description", [city({ description: undefined }), paris], [arc()], /description/],
    ["a misspelt field", [city({ colour: "#E62117" }), paris], [arc()], /unknown field "colour"/],
  ])("finds %s", (_, locations, arcs, message) => {
    const problems = check(locations, arcs);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(message);
  });
});

describe("journeyProblems", () => {
  const entry = (over: object = {}) => ({ category: "normal", title: "A job", type: "Work", ...over });
  const check = (item: object) => journeyProblems({ timeline: [item] }, (path) => path === "pdf/cv.pdf");

  it.each([
    ["a plain entry", entry()],
    ["a year", { category: "year-stamp", year: "2024" }],
    ["Now", { category: "year-stamp", year: "Now" }],
    ["empty optional fields", entry({ details: null, infolink: null, highlights: null })],
    ["a web link", entry({ infolink: "https://example.com" })],
    ["a file in public/", entry({ infolink: "pdf/cv.pdf" })],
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
    ["a link to a missing file", entry({ infolink: "pdf/gone.pdf" }), /pdf\/gone\.pdf/],
    ["a script link", entry({ infolink: "javascript:alert(1)" }), /javascript/],
  ])("finds %s", (_, item, message) => {
    const problems = check(item);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(message);
  });
});
