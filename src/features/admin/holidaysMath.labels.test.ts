import { describe, expect, it } from "bun:test";
import {
  countdownLabel,
  downloadIcs,
  employeesOff,
  holidaysOfficeLine,
  monthShort,
  officeLabel,
  weekdayNameOf,
} from "./holidaysMath";

/**
 * The holiday math helpers the pages lean on beyond the long-weekend finder:
 * weekday/month labels, the tenant office line, banner countdown, headcount
 * fallbacks when the wire omits `employeesOff`, honest office chips for
 * removed offices, and the .ics download wiring.
 */

describe("holidaysMath: labels, headcounts and download", () => {
  it("labels weekdays and months, falling back for an impossible month", () => {
    expect(monthShort("2026-11-08")).toBe("Nov");
    expect(weekdayNameOf("2026-11-08")).toBe("Sunday");
    expect(monthShort("2026-13-01")).toBe("2026-13-01");
  });

  it("writes the office line for zero, one and many offices", () => {
    expect(holidaysOfficeLine([])).toBe("Official holidays across your offices");
    expect(holidaysOfficeLine([{ name: "Head Office" }])).toBe(
      "Official holidays for all 1 office · Head Office",
    );
    expect(
      holidaysOfficeLine([{ name: "Head Office" }, { name: "Branch" }, { name: "Site" }]),
    ).toBe("Official holidays for all 3 offices · Head Office, Branch & Site");
  });

  it("counts down to today, tomorrow and later dates", () => {
    expect(countdownLabel("2026-11-27", "2026-11-28")).toBe("Today");
    expect(countdownLabel("2026-11-20", "2026-11-28")).toBe("Today");
    expect(countdownLabel("2026-11-29", "2026-11-28")).toBe("Tomorrow");
    expect(countdownLabel("2026-12-03", "2026-11-28")).toBe("In 5 days");
  });

  it("prefers the server's headcount, even zero, and falls back to the roster", () => {
    const offices = [
      { officeId: "o-1", staffCount: 4 },
      { officeId: "o-2", staffCount: 3 },
    ];
    expect(employeesOff({ scope: "all", officeIds: [], employeesOff: 0 }, offices, 2)).toBe(0);
    expect(employeesOff({ scope: "all", officeIds: [], employeesOff: 9 }, offices, 2)).toBe(9);
    expect(employeesOff({ scope: "all", officeIds: [] }, offices, 2)).toBe(9);
    expect(employeesOff({ officeIds: [] }, offices, 2)).toBe(9);
    expect(employeesOff({ scope: "offices", officeIds: ["o-1", "gone"] }, offices, 2)).toBe(4);
    expect(employeesOff({ scope: "offices", officeIds: [] }, offices, 2)).toBe(0);
    const nullHeadcount = {
      scope: "all",
      officeIds: [],
      employeesOff: null,
    } as unknown as Parameters<typeof employeesOff>[0];
    expect(employeesOff(nullHeadcount, offices, 1)).toBe(8);
  });

  it("labels the office scope and is honest when every covered office was removed", () => {
    const names = new Map([
      ["o-1", "Head Office"],
      ["o-2", "Branch"],
    ]);
    expect(officeLabel({ scope: "all", officeIds: ["o-1"] }, names)).toBe("All Offices");
    expect(officeLabel({ officeIds: ["o-1"] }, names)).toBe("All Offices");
    expect(officeLabel({ scope: "offices", officeIds: ["o-1", "o-2"] }, names)).toBe(
      "Head Office, Branch",
    );
    expect(officeLabel({ scope: "offices", officeIds: ["o-1", "gone"] }, names)).toBe(
      "Head Office",
    );
    expect(officeLabel({ scope: "offices", officeIds: ["gone"] }, names)).toBe(
      "Offices no longer listed",
    );
    expect(officeLabel({ scope: "offices" }, names)).toBe("Offices no longer listed");
  });

  it("downloads the .ics as a dated file and revokes its object URL", async () => {
    const realCreate = URL.createObjectURL;
    const realRevoke = URL.revokeObjectURL;
    const realClick = HTMLAnchorElement.prototype.click;
    let savedBlob: Blob | null = null;
    let createdUrl = "";
    let revokedUrl = "";
    let clicked: { download: string; href: string } | null = null;
    URL.createObjectURL = ((blob: Blob) => {
      savedBlob = blob;
      createdUrl = "blob:holiday-ics";
      return createdUrl;
    }) as typeof URL.createObjectURL;
    URL.revokeObjectURL = ((url: string) => {
      revokedUrl = url;
    }) as typeof URL.revokeObjectURL;
    HTMLAnchorElement.prototype.click = function click(this: HTMLAnchorElement) {
      clicked = { download: this.download, href: this.href };
    };
    try {
      downloadIcs(
        [{ id: "h1", date: "2026-10-02", name: "Gandhi Jayanti", scope: "all", officeIds: [] }],
        "2026",
      );
    } finally {
      URL.createObjectURL = realCreate;
      URL.revokeObjectURL = realRevoke;
      HTMLAnchorElement.prototype.click = realClick;
    }
    const clickedResult = (): { download: string; href: string } | null => clicked;
    const savedBlobResult = (): Blob | null => savedBlob;
    expect(clickedResult()).toEqual({ download: "fenzit-holidays-2026.ics", href: createdUrl });
    expect(revokedUrl).toBe(createdUrl);
    expect(savedBlobResult()?.type).toBe("text/calendar;charset=utf-8");
    const text = await (savedBlobResult() as unknown as Blob).text();
    expect(text).toContain("BEGIN:VCALENDAR");
    expect(text).toContain("UID:h1@holidays.fenzit.com");
  });
});
