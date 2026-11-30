import { describe, expect, test } from "bun:test";
import { render, screen } from "@testing-library/react";
import { ImportActionBar } from "./ImportActionBar";

function mount(props: Partial<Parameters<typeof ImportActionBar>[0]> = {}) {
  return render(
    <ImportActionBar
      importCount={7}
      skippedCount={3}
      checking={false}
      downloadBusy={false}
      canDownloadErrors
      disabled={false}
      onDownload={() => undefined}
      onImport={() => undefined}
      {...props}
    />,
  );
}

describe("ImportActionBar", () => {
  test("states the consequence before the verb", () => {
    mount();
    expect(
      screen.getByText(
        "7 employees will be added to your company. 3 rows with errors will be skipped.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add 7 employees" })).toBeInTheDocument();
  });

  test("the count in the button is the count that will be created", () => {
    mount({ importCount: 1, skippedCount: 0 });
    expect(screen.getByText("1 employee will be added to your company.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add 1 employee" })).toBeInTheDocument();
  });

  test("a check in flight says so and blocks the import", () => {
    mount({ checking: true, disabled: true });
    expect(screen.getByText("Checking all employee details…")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add 7 employees" })).toBeDisabled();
  });

  test("nothing ready is a stated reason, not just a dead button", () => {
    mount({ importCount: 0, skippedCount: 4, disabled: true });
    expect(
      screen.getByText(
        "No employees are ready to be added. Please fix the errors in at least one row. 4 rows with errors will be skipped.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add employees" })).toBeDisabled();
  });
});
