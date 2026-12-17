import { describe, expect, test } from "bun:test";
import { fireEvent, render, screen } from "@testing-library/react";
import { ImportUploadStep, MAX_UPLOAD_BYTES } from "./ImportUploadStep";
import { REVIEW_COLUMNS } from "./reviewColumns";

function mount(onFile: (file: File) => void = () => undefined) {
  render(
    <ImportUploadStep
      busy={false}
      error={null}
      onFile={onFile}
      onTryAgain={() => undefined}
      onTemplate={() => undefined}
      templateBusy={false}
    />,
  );
}

function choose(file: File) {
  const input = document.querySelector('input[type="file"]') as HTMLInputElement;
  fireEvent.change(input, { target: { files: [file] } });
}

function pick(name: string, type = "") {
  choose(new File(["x"], name, { type }));
}

describe("ImportUploadStep", () => {
  test("leads with the template and the three facts the sheet carries", () => {
    mount();
    expect(
      screen.getByRole("heading", { name: "Step 1 · Download the Excel file" }),
    ).toBeInTheDocument();
    expect(REVIEW_COLUMNS).toHaveLength(21);
    const columnsFact = screen.getByText(/columns\. Only 2 are required/);
    expect(columnsFact.textContent).toBe(
      `${REVIEW_COLUMNS.length} columns. Only 2 are required: Full name and Mobile number.`,
    );
    expect(screen.getByText("Enter dates as DD/MM/YYYY.")).toBeInTheDocument();
    expect(screen.getByText(/Add up to 500 employees in one file/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Download Excel file" })).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Step 2 · Upload your employee details" }),
    ).toBeInTheDocument();
  });

  test("a wrong file type is refused before anything is uploaded", () => {
    const picked: File[] = [];
    mount((file) => picked.push(file));
    pick("notes.txt", "text/plain");
    expect(screen.getByText("Please upload the Excel template or a CSV file.")).toBeInTheDocument();
    expect(picked).toHaveLength(0);
  });

  test("a template-shaped file goes to the parser", () => {
    const picked: File[] = [];
    mount((file) => picked.push(file));
    pick("team.xlsx");
    expect(picked.map((f) => f.name)).toEqual(["team.xlsx"]);
  });

  test("accepts a file exactly at the 5 MB limit", () => {
    const picked: File[] = [];
    mount((file) => picked.push(file));
    choose(new File([new Uint8Array(MAX_UPLOAD_BYTES)], "team.xlsx"));
    expect(picked).toHaveLength(1);
    expect(picked[0].size).toBe(MAX_UPLOAD_BYTES);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  test("rejects a file one byte over the 5 MB limit before anything is uploaded", () => {
    const picked: File[] = [];
    mount((file) => picked.push(file));
    choose(new File([new Uint8Array(MAX_UPLOAD_BYTES + 1)], "team.xlsx"));
    expect(
      screen.getByText("The file is too large. Please upload a file smaller than 5 MB."),
    ).toBeInTheDocument();
    expect(picked).toHaveLength(0);
  });

  test("a server file-level error is inline, with the way out", () => {
    render(
      <ImportUploadStep
        busy={false}
        error="This template is out of date. Download it again."
        onFile={() => undefined}
        onTryAgain={() => undefined}
        onTemplate={() => undefined}
        templateBusy={false}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("This template is out of date");
    expect(screen.getByRole("button", { name: "Choose another file" })).toBeInTheDocument();
  });
});
