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

  test("dropping a valid file hands it to the parser and stops the browser opening it", () => {
    const picked: File[] = [];
    const dragged: string[] = [];
    render(
      <ImportUploadStep
        busy={false}
        error="Stale server error"
        onFile={(file) => picked.push(file)}
        onTryAgain={() => dragged.push("retry")}
        onTemplate={() => undefined}
        templateBusy={false}
      />,
    );
    const drop = screen.getByText("Drop your file here").closest("label") as HTMLElement;
    expect(fireEvent.dragOver(drop)).toBe(false);
    const file = new File(["x"], "team.csv");
    expect(fireEvent.drop(drop, { dataTransfer: { files: [file] } })).toBe(false);
    expect(picked).toEqual([file]);
    expect(dragged).toEqual([]);
  });

  test("a busy check ignores drops and disables the file input", () => {
    const picked: File[] = [];
    render(
      <ImportUploadStep
        busy
        error={null}
        onFile={(file) => picked.push(file)}
        onTryAgain={() => undefined}
        onTemplate={() => undefined}
        templateBusy
      />,
    );
    const drop = screen.getByText("Checking your file…").closest("label") as HTMLElement;
    fireEvent.dragOver(drop);
    fireEvent.drop(drop, { dataTransfer: { files: [new File(["x"], "team.csv")] } });
    expect(picked).toEqual([]);
    expect(document.querySelector('input[type="file"]')).toBeDisabled();
    expect(screen.getByRole("button", { name: "Downloading…" })).toBeDisabled();
  });

  test("Choose another file clears the inline error, asks the page to reset, and empties the picker", () => {
    let retries = 0;
    render(
      <ImportUploadStep
        busy={false}
        error={null}
        onFile={() => undefined}
        onTryAgain={() => {
          retries += 1;
        }}
        onTemplate={() => undefined}
        templateBusy={false}
      />,
    );
    pick("notes.txt", "text/plain");
    expect(screen.getByText("Please upload the Excel template or a CSV file.")).toBeInTheDocument();
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.click(screen.getByRole("button", { name: "Choose another file" }));
    expect(retries).toBe(1);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(input.value).toBe("");
  });
});
