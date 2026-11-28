import { fromDateTimeLocal, isWithinWindow, toDateTimeLocal } from "./dates";

describe("isWithinWindow", () => {
  const now = new Date("2026-06-01");

  it("is true when started and there is no end", () => {
    expect(isWithinWindow("2026-01-01", null, now)).toBe(true);
  });

  it("is false once the end has passed", () => {
    expect(isWithinWindow("2026-01-01", "2026-02-01", now)).toBe(false);
  });

  it("is false before the start", () => {
    expect(isWithinWindow("2026-07-01", null, now)).toBe(false);
  });

  it("includes the start instant and excludes the end instant", () => {
    expect(isWithinWindow("2026-06-01", "2026-07-01", now)).toBe(true);
    expect(isWithinWindow("2026-01-01", "2026-06-01", now)).toBe(false);
  });

  it("is false for an unparseable start", () => {
    expect(isWithinWindow("not a date", null, now)).toBe(false);
  });
});

/** Runs `fn` with the device clock set to another time zone. */
function inDeviceZone<T>(zone: string, fn: () => T): T {
  const before = process.env.TZ;
  process.env.TZ = zone;
  try {
    return fn();
  } finally {
    process.env.TZ = before;
  }
}

describe("toDateTimeLocal", () => {
  it("shows Philippine time (UTC+8), to the minute", () => {
    expect(toDateTimeLocal("2026-12-01T01:05:42.000Z")).toBe(
      "2026-12-01T09:05",
    );
  });

  it("crosses midnight into the next Philippine day", () => {
    expect(toDateTimeLocal("2026-12-31T17:30:00Z")).toBe("2027-01-01T01:30");
  });

  it("does not depend on the device's time zone", () => {
    for (const zone of ["America/New_York", "Europe/London", "UTC"]) {
      expect(
        inDeviceZone(zone, () => toDateTimeLocal("2026-12-01T01:05:42Z")),
      ).toBe("2026-12-01T09:05");
    }
  });

  it("is empty for an unreadable timestamp", () => {
    expect(toDateTimeLocal("not a date")).toBe("");
  });
});

describe("fromDateTimeLocal", () => {
  it("reads a form value as Philippine time (UTC+8)", () => {
    expect(fromDateTimeLocal("2026-12-01T09:00")).toBe(
      Date.parse("2026-12-01T01:00:00Z"),
    );
    expect(fromDateTimeLocal("2026-12-01T09:00:30")).toBe(
      Date.parse("2026-12-01T01:00:30Z"),
    );
  });

  it("does not depend on the device's time zone", () => {
    for (const zone of ["America/New_York", "Europe/London", "UTC"]) {
      expect(
        inDeviceZone(zone, () => fromDateTimeLocal("2026-12-01T09:00")),
      ).toBe(Date.parse("2026-12-01T01:00:00Z"));
    }
  });

  it("round-trips with toDateTimeLocal", () => {
    expect(
      toDateTimeLocal(
        new Date(fromDateTimeLocal("2026-03-05T23:45")).toISOString(),
      ),
    ).toBe("2026-03-05T23:45");
  });

  it("leaves a value that has its own zone or is a plain date to the Date parser", () => {
    expect(fromDateTimeLocal("2026-12-01T09:00:00Z")).toBe(
      Date.parse("2026-12-01T09:00:00Z"),
    );
    expect(fromDateTimeLocal("2026-12-01T09:00:00+02:00")).toBe(
      Date.parse("2026-12-01T07:00:00Z"),
    );
  });

  it("is NaN for an empty or unreadable value", () => {
    expect(fromDateTimeLocal("")).toBeNaN();
    expect(fromDateTimeLocal("soon")).toBeNaN();
    expect(fromDateTimeLocal("2026-13-45T99:99")).toBeNaN();
  });

  it("rejects a date that does not exist instead of rolling it over", () => {
    expect(fromDateTimeLocal("2026-02-30T10:00")).toBeNaN();
    expect(fromDateTimeLocal("2026-04-31T10:00")).toBeNaN();
    expect(fromDateTimeLocal("2027-02-29T10:00")).toBeNaN();
    expect(fromDateTimeLocal("2026-12-01T24:00")).toBeNaN();
    expect(fromDateTimeLocal("2026-12-01T09:60")).toBeNaN();
    expect(fromDateTimeLocal("2026-12-01T09:00:60")).toBeNaN();
  });

  it("accepts the last day of a month and a leap day", () => {
    expect(fromDateTimeLocal("2026-04-30T23:59")).toBe(
      Date.parse("2026-04-30T15:59:00Z"),
    );
    expect(fromDateTimeLocal("2028-02-29T10:00")).toBe(
      Date.parse("2028-02-29T02:00:00Z"),
    );
  });
});

describe("test time zone", () => {
  it("is pinned to Asia/Manila so local-time tests do not depend on the machine", () => {
    expect(process.env.TZ).toBe("Asia/Manila");
    expect(new Date(2026, 11, 1, 9, 0).toISOString()).toBe(
      "2026-12-01T01:00:00.000Z",
    );
  });
});
