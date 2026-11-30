import { describe, expect, test } from "bun:test";
import { fireEvent, render, screen } from "@testing-library/react";
import { ImportUploadStep } from "./ImportUploadStep";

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

function pick(name: string, type = "") {
  const input = document.querySelector('input[type="file"]') as HTMLInputElement;
  const file = new File(["x"], name, { type });
  fireEvent.change(input, { target: { files: [file] } });
}

describe("ImportUploadStep", () => {
  test("leads with the template and the three facts the sheet carries", () => {
    mount();
    expect(
      screen.getByRole("heading", { name: "Step 1 · Download the Excel file" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/20 columns\. Only 2 are required/)).toBeInTheDocument();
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
