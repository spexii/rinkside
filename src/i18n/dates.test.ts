import { describe, expect, it } from "vitest";
import { formatDate } from "./dates";

describe("formatDate", () => {
  it("writes a date the way the language does", () => {
    expect(formatDate("2026-05-01", "fi")).toBe("1.5.2026");
    expect(formatDate("2026-12-24", "fi")).toBe("24.12.2026");
    expect(formatDate("2026-05-01", "en")).toBe("May 1, 2026");
  });

  it("does not move a date with the time zone of the server", () => {
    expect(formatDate("2026-01-01", "en")).toBe("Jan 1, 2026");
    expect(formatDate("2026-01-01T23:30:00Z", "fi")).toBe("1.1.2026");
  });

  it("shows what is not a date, and nothing for nothing", () => {
    expect(formatDate("soon", "fi")).toBe("soon");
    expect(formatDate(null, "fi")).toBe("");
    expect(formatDate(undefined, "en")).toBe("");
  });
});
