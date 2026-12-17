import { describe, expect, it } from "bun:test";
import type { TrackRelease, TrackRow } from "./playApi";
import {
  activeRollout,
  carryForward,
  headlineRelease,
  lastValue,
  percent,
  releaseNote,
  releasePill,
  safeHttpsLink,
  safePlayLink,
  shortDate,
  sortTracks,
  timeAgo,
  trackLabel,
} from "./playFormat";

function release(overrides: Partial<TrackRelease> = {}): TrackRelease {
  return {
    name: "1.5.0",
    versionCodes: [150],
    status: "completed",
    userFraction: null,
    inAppUpdatePriority: 0,
    releaseNotes: [],
    lifecycle: null,
    ...overrides,
  };
}

function row(track: string, releases: TrackRelease[]): TrackRow {
  return { track, releases };
}

describe("percent", () => {
  it("shows a dash for a missing reading and scales fractions to percentages", () => {
    expect(percent(null)).toBe("—");
    expect(percent(0)).toBe("0.00%");
    expect(percent(0.0109)).toBe("1.09%");
    expect(percent(0.5, 0)).toBe("50%");
  });

  it("rounds at the requested digit count", () => {
    expect(percent(0.12345, 1)).toBe("12.3%");
    expect(percent(0.999, 0)).toBe("100%");
  });
});

describe("timeAgo and shortDate", () => {
  const now = Date.parse("2026-12-17T12:00:00.000Z");
  const ago = (ms: number) => new Date(now - ms).toISOString();

  it("names a missing or unparseable timestamp instead of throwing", () => {
    expect(timeAgo(null, now)).toBe("never");
    expect(timeAgo("not-a-date", now)).toBe("unknown");
  });

  it("keeps readings under a minute at just now, including slightly future timestamps", () => {
    expect(timeAgo(ago(29_000), now)).toBe("just now");
    expect(timeAgo(ago(-30_000), now)).toBe("just now");
  });

  it("counts minutes and hours up to a day", () => {
    expect(timeAgo(ago(31_000), now)).toBe("1 min ago");
    expect(timeAgo(ago(12 * 60_000), now)).toBe("12 min ago");
    expect(timeAgo(ago(59 * 60_000), now)).toBe("59 min ago");
    expect(timeAgo(ago(2 * 3_600_000), now)).toBe("2 h ago");
    expect(timeAgo(ago(23 * 3_600_000), now)).toBe("23 h ago");
  });

  it("uses singular and plural days up to a week", () => {
    expect(timeAgo(ago(25 * 3_600_000), now)).toBe("1 day ago");
    expect(timeAgo(ago(3 * 86_400_000), now)).toBe("3 days ago");
    expect(timeAgo(ago(7 * 86_400_000), now)).toBe("7 days ago");
  });

  it("falls back to a short date past a week", () => {
    const old = "2026-12-01T12:00:00.000Z";
    expect(timeAgo(old, now)).toBe(shortDate(old));
    expect(shortDate(old)).toBe("1 Dec 2026");
  });
});

describe("trackLabel and sortTracks", () => {
  it("uses Play's names for the four built-in tracks and keeps a custom name as-is", () => {
    expect(trackLabel("production")).toBe("Production");
    expect(trackLabel("beta")).toBe("Open testing");
    expect(trackLabel("alpha")).toBe("Closed testing");
    expect(trackLabel("internal")).toBe("Internal testing");
    expect(trackLabel("qa-ring")).toBe("qa-ring");
  });

  it("puts known tracks in Play order and custom tracks last, without mutating the input", () => {
    const input = [
      row("internal", []),
      row("qa-ring", []),
      row("beta", []),
      row("production", []),
      row("alpha", []),
      row("another", []),
    ];
    const sorted = sortTracks(input);

    expect(sorted.map((r) => r.track)).toEqual([
      "production",
      "beta",
      "alpha",
      "internal",
      "qa-ring",
      "another",
    ]);
    expect(input.map((r) => r.track)).toEqual([
      "internal",
      "qa-ring",
      "beta",
      "production",
      "alpha",
      "another",
    ]);
  });
});

describe("releasePill", () => {
  it("lets the review state win over the track status", () => {
    expect(releasePill(release({ lifecycle: "IN_REVIEW", status: "completed" }))).toEqual({
      label: "In review",
      tone: "warn",
    });
    expect(releasePill(release({ lifecycle: "NOT_APPROVED", status: "completed" }))).toEqual({
      label: "Rejected",
      tone: "bad",
    });
    expect(releasePill(release({ lifecycle: "REJECTED", status: "inProgress" }))).toEqual({
      label: "Rejected",
      tone: "bad",
    });
  });

  it("maps every track status to its label and tone, including a missing fraction", () => {
    expect(releasePill(release({ status: "completed" }))).toEqual({
      label: "Live for everyone",
      tone: "good",
    });
    expect(releasePill(release({ status: "inProgress", userFraction: 0.25 }))).toEqual({
      label: "Rolling out 25%",
      tone: "progress",
    });
    expect(releasePill(release({ status: "inProgress", userFraction: null }))).toEqual({
      label: "Rolling out —",
      tone: "progress",
    });
    expect(releasePill(release({ status: "halted", userFraction: 0.1 }))).toEqual({
      label: "Halted at 10%",
      tone: "bad",
    });
    expect(releasePill(release({ status: "draft" }))).toEqual({ label: "Draft", tone: "neutral" });
  });

  it("shows an unknown status as-is and empty status as Unknown", () => {
    expect(releasePill(release({ status: "paused" }))).toEqual({
      label: "paused",
      tone: "neutral",
    });
    expect(releasePill(release({ status: "" }))).toEqual({ label: "Unknown", tone: "neutral" });
  });
});

describe("activeRollout", () => {
  it("is null when there are no rows, no production track, or only settled releases", () => {
    expect(activeRollout(null)).toBeNull();
    expect(activeRollout([row("beta", [release({ status: "inProgress" })])])).toBeNull();
    expect(
      activeRollout([
        row("production", [release({ status: "completed" }), release({ status: "draft" })]),
      ]),
    ).toBeNull();
  });

  it("returns a production in-progress or halted release", () => {
    const inProgress = release({ status: "inProgress", userFraction: 0.2 });
    const halted = release({ status: "halted", userFraction: 0.2 });
    expect(activeRollout([row("production", [halted, inProgress])])).toBe(halted);
    expect(activeRollout([row("production", [inProgress])])).toBe(inProgress);
  });
});

describe("headlineRelease", () => {
  it("prefers in progress, then halted, then completed, then the first release", () => {
    const inProgress = release({ status: "inProgress" });
    const halted = release({ status: "halted" });
    const completed = release({ status: "completed" });
    const draft = release({ status: "draft" });

    expect(headlineRelease(row("production", [draft, completed, halted, inProgress]))).toBe(
      inProgress,
    );
    expect(headlineRelease(row("production", [draft, completed, halted]))).toBe(halted);
    expect(headlineRelease(row("production", [draft, completed]))).toBe(completed);
    expect(headlineRelease(row("production", [draft]))).toBe(draft);
    expect(headlineRelease(row("production", []))).toBeNull();
  });
});

describe("releaseNote", () => {
  it("prefers English notes, falls back to the first note, and trims the text", () => {
    expect(
      releaseNote(
        release({
          releaseNotes: [
            { language: "hi-IN", text: "Hindi" },
            { language: "en-US", text: "  English  " },
          ],
        }),
      ),
    ).toBe("English");
    expect(releaseNote(release({ releaseNotes: [{ language: "hi-IN", text: " Hindi " }] }))).toBe(
      "Hindi",
    );
  });

  it("is null when there are no notes or only blank text", () => {
    expect(releaseNote(release())).toBeNull();
    expect(releaseNote(release({ releaseNotes: [{ language: "en-US", text: "   " }] }))).toBeNull();
  });
});

describe("lastValue and carryForward", () => {
  it("returns the last non-null reading, keeping a zero, or null when the series is empty", () => {
    expect(lastValue([])).toBeNull();
    expect(lastValue([null, null])).toBeNull();
    expect(lastValue([0.1, null, 0.2, null])).toBeCloseTo(0.2);
    expect(lastValue([null, 0, null])).toBe(0);
  });

  it("fills gaps with the nearest reading, or zero when every point is null", () => {
    expect(carryForward([null, null, 0.1, null, 0.2])).toEqual([0.1, 0.1, 0.1, 0.1, 0.2]);
    expect(carryForward([0, null])).toEqual([0, 0]);
    expect(carryForward([null, null])).toEqual([0, 0]);
    expect(carryForward([])).toEqual([]);
  });
});

describe("safePlayLink and safeHttpsLink", () => {
  it("accepts only https Google Play Console links", () => {
    const good = "https://play.google.com/console/app/1/quality";
    expect(safePlayLink(good)).toBe(good);
    expect(safePlayLink("http://play.google.com/console")).toBeNull();
    expect(safePlayLink("https://play.google.com.evil.example/")).toBeNull();
    expect(safePlayLink("https://evil.example/?next=https://play.google.com/")).toBeNull();
    expect(safePlayLink(null)).toBeNull();
    expect(safePlayLink("")).toBeNull();
  });

  it("accepts a parseable https URL and rejects other schemes or malformed text", () => {
    expect(safeHttpsLink("https://fenzit.com/path?x=1")).toBe("https://fenzit.com/path?x=1");
    expect(safeHttpsLink("http://fenzit.com")).toBeNull();
    expect(safeHttpsLink("javascript:alert(1)")).toBeNull();
    expect(safeHttpsLink("not a url")).toBeNull();
    expect(safeHttpsLink(null)).toBeNull();
  });
});
