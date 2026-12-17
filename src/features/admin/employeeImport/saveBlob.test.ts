import { describe, expect, it } from "bun:test";
import { saveBlob } from "./saveBlob";

// A downloaded file must be handed to a real anchor click, removed from the
// document straight after, and have its object URL revoked so the blob leaks
// nowhere.

describe("saveBlob", () => {
  it("clicks a temporary anchor with the file name, then removes it and revokes the URL", () => {
    const realCreate = URL.createObjectURL;
    const realRevoke = URL.revokeObjectURL;
    const created: Array<Blob | MediaSource> = [];
    const revoked: string[] = [];
    const clicks: Array<{ href: string; download: string; connected: boolean }> = [];
    const blob = new Blob(["rows"], { type: "text/csv" });
    const url = "blob:saved-file";
    const listener = (event: Event) => {
      event.preventDefault();
      const link = event.target;
      if (link instanceof HTMLAnchorElement) {
        clicks.push({
          href: link.href,
          download: link.download,
          connected: link.isConnected,
        });
      }
    };
    document.addEventListener("click", listener, { capture: true });
    URL.createObjectURL = (value: Blob | MediaSource) => {
      created.push(value);
      return "blob:saved-file";
    };
    URL.revokeObjectURL = (value: string) => {
      revoked.push(value);
    };
    try {
      saveBlob(blob, "fenzit-employees-failed-rows.xlsx");
    } finally {
      document.removeEventListener("click", listener, { capture: true });
      URL.createObjectURL = realCreate;
      URL.revokeObjectURL = realRevoke;
    }

    expect(created).toEqual([blob]);
    expect(clicks).toEqual([
      { href: url, download: "fenzit-employees-failed-rows.xlsx", connected: true },
    ]);
    expect(revoked).toEqual([url]);
    expect(document.querySelectorAll("a[download]")).toHaveLength(0);
  });
});
