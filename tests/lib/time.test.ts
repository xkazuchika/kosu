import { test, expect } from "vitest";

import {
  addCalendarDays,
  formatStoredTimestamp,
  formatSignedHours,
  getCalendarDate,
  getCalendarMonth,
  getMonthTiming,
  getPreviousMonth,
  getWeekdayLabel,
  isSaturdayDate,
  isSundayDate,
  isValidCalendarDate,
  isValidDailyHours,
  isValidMonth,
  isValidQuarterHour,
  isWeekendDate,
  listMonthDates,
  listWeekDates,
  normalizeTimeZone,
  parseStoredTimestamp,
  resolveMonth,
} from "../../app/lib/time";

test("isValidQuarterHour accepts 0.25 increments", () => {
  expect(isValidQuarterHour(0.25)).toBe(true);
  expect(isValidQuarterHour(0.5)).toBe(true);
  expect(isValidQuarterHour(1.25)).toBe(true);
  expect(isValidQuarterHour(8)).toBe(true);
});

test("isValidQuarterHour rejects invalid increments", () => {
  expect(isValidQuarterHour(0)).toBe(false);
  expect(isValidQuarterHour(0.1)).toBe(false);
  expect(isValidQuarterHour(0.33)).toBe(false);
  expect(isValidQuarterHour(1.23)).toBe(false);
  expect(isValidQuarterHour(-1)).toBe(false);
});

test("daily hours are bounded to 24 hours", () => {
  expect(isValidDailyHours(0.25)).toBe(true);
  expect(isValidDailyHours(24)).toBe(true);
  expect(isValidDailyHours(24.25)).toBe(false);
  expect(isValidDailyHours(0)).toBe(false);
});

test("calendar date validation rejects normalized and impossible dates", () => {
  expect(isValidCalendarDate("2026-02-28")).toBe(true);
  expect(isValidCalendarDate("2028-02-29")).toBe(true);
  expect(isValidCalendarDate("2026-02-29")).toBe(false);
  expect(isValidCalendarDate("2026-04-31")).toBe(false);
  expect(isValidCalendarDate("2026-2-03")).toBe(false);
  expect(isValidCalendarDate("0000-01-01")).toBe(false);
  expect(listWeekDates("2026-02-29")).toEqual([]);
});

test("listMonthDates returns UTC-safe month dates", () => {
  const dates = listMonthDates("2026-07");

  expect(dates).toHaveLength(31);
  expect(dates[0]).toBe("2026-07-01");
  expect(dates[30]).toBe("2026-07-31");
});

test("month and timezone validation rejects invalid calendar configuration", () => {
  expect(isValidMonth("2026-07")).toBe(true);
  expect(isValidMonth("2026-13")).toBe(false);
  expect(normalizeTimeZone("Asia/Tokyo")).toBe("Asia/Tokyo");
  expect(normalizeTimeZone("Not/A_Timezone")).toBeNull();
  expect(normalizeTimeZone(" UTC ")).toBe("UTC");
});

test("a missing or invalid month falls back to the given month", () => {
  expect(resolveMonth("2026-07", "2026-12")).toBe("2026-07");
  expect(resolveMonth("2026-13", "2026-12")).toBe("2026-12");
  expect(resolveMonth("", "2026-12")).toBe("2026-12");
  expect(resolveMonth(null, "2026-12")).toBe("2026-12");
});

test("signed hours mark only increases with a plus sign", () => {
  expect(formatSignedHours(1.5)).toBe("+1.5h");
  expect(formatSignedHours(0)).toBe("0h");
  expect(formatSignedHours(-2)).toBe("-2h");
});

test("workspace calendar follows timezone day and month boundaries", () => {
  const referenceTime = new Date("2026-07-31T15:30:00.000Z");

  expect(getCalendarDate(referenceTime, "UTC")).toBe("2026-07-31");
  expect(getCalendarMonth(referenceTime, "UTC")).toBe("2026-07");
  expect(getCalendarDate(referenceTime, "Asia/Tokyo")).toBe("2026-08-01");
  expect(getCalendarMonth(referenceTime, "Asia/Tokyo")).toBe("2026-08");
});

test("weekday helpers label weekends", () => {
  expect(getWeekdayLabel("2026-07-04")).toBe("土");
  expect(getWeekdayLabel("2026-07-05")).toBe("日");
  expect(isWeekendDate("2026-07-04")).toBe(true);
  expect(isSaturdayDate("2026-07-04")).toBe(true);
  expect(isSundayDate("2026-07-05")).toBe(true);
  expect(isSundayDate("2026-07-04")).toBe(false);
  expect(isWeekendDate("2026-07-06")).toBe(false);
});

test("week helpers return Monday through Sunday across month boundaries", () => {
  expect(listWeekDates("2026-07-01")).toEqual([
    "2026-06-29",
    "2026-06-30",
    "2026-07-01",
    "2026-07-02",
    "2026-07-03",
    "2026-07-04",
    "2026-07-05",
  ]);
  expect(addCalendarDays("2026-12-31", 1)).toBe("2027-01-01");
});

test("month timing treats the last day as ready to close", () => {
  expect(getPreviousMonth("2027-01")).toBe("2026-12");
  expect(getMonthTiming("2027-01", "2026-12-31")).toBe("future");
  expect(getMonthTiming("2026-12", "2026-12-30")).toBe("in_progress");
  expect(getMonthTiming("2026-12", "2026-12-31")).toBe("ended");
  expect(getMonthTiming("2026-11", "2026-12-01")).toBe("ended");
});

test("stored timestamps are read as UTC in both formats", () => {
  const expected = "2026-12-17T23:00:00.000Z";
  expect(parseStoredTimestamp("2026-12-17 23:00:00").toISOString()).toBe(
    expected,
  );
  expect(parseStoredTimestamp(expected).toISOString()).toBe(expected);
});

test("stored timestamps are shown in the given time zone", () => {
  expect(formatStoredTimestamp("2026-12-17 15:05:00", "Asia/Tokyo")).toBe(
    "2026-12-18 00:05",
  );
  expect(formatStoredTimestamp("2026-12-17T23:00:00.000Z", "UTC")).toBe(
    "2026-12-17 23:00",
  );
});
