import { afterEach, describe, expect, it, mock } from "bun:test";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MessageField } from "./MessageField";

afterEach(cleanup);

function renderField(props: Partial<Parameters<typeof MessageField>[0]> = {}) {
  const onChange = props.onChange ?? mock((_: string) => {});
  render(
    <MessageField
      id="config-android-message"
      name="android.message"
      label="Update message"
      value=""
      onChange={onChange}
      {...props}
    />,
  );
  return onChange;
}

describe("MessageField", () => {
  it("links the label, live count and textarea, and shows no error when valid", () => {
    renderField({ value: "Please update" });
    const textarea = screen.getByLabelText("Update message") as HTMLTextAreaElement;

    expect(textarea.name).toBe("android.message");
    expect(textarea.value).toBe("Please update");
    expect(textarea.maxLength).toBe(500);
    expect(textarea.getAttribute("aria-invalid")).toBeNull();
    expect(textarea.getAttribute("aria-describedby")).toBe("config-android-message-count");
    expect(document.getElementById("config-android-message-count")?.textContent).toBe(
      "13 of 500 characters",
    );
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("reports every keystroke to the parent", () => {
    const onChange = renderField();
    const textarea = screen.getByLabelText("Update message");

    fireEvent.change(textarea, { target: { value: "New text" } });

    expect(onChange).toHaveBeenCalledWith("New text");
  });

  it("counts an empty field as zero and a maximum-length field as 500", () => {
    const { rerender } = render(
      <MessageField id="msg" name="msg" label="Message" value="" onChange={mock(() => {})} />,
    );
    expect(screen.getByText("0 of 500 characters")).toBeTruthy();

    rerender(
      <MessageField
        id="msg"
        name="msg"
        label="Message"
        value={"x".repeat(500)}
        onChange={mock(() => {})}
      />,
    );
    expect(screen.getByText("500 of 500 characters")).toBeTruthy();
  });

  it("announces an error and links it alongside the count for screen readers", () => {
    renderField({ value: "x", error: "Keep the message to 500 characters or fewer." });
    const textarea = screen.getByLabelText("Update message");
    const alert = screen.getByRole("alert");

    expect(alert.textContent).toBe("Keep the message to 500 characters or fewer.");
    expect(textarea.getAttribute("aria-invalid")).toBe("true");
    expect(textarea.getAttribute("aria-describedby")).toBe(
      "config-android-message-count config-android-message-error",
    );
    expect(document.getElementById("config-android-message-error")).toBe(alert);
  });
});
