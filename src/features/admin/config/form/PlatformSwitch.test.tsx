import { afterEach, describe, expect, it, mock } from "bun:test";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { PlatformSwitch } from "./PlatformSwitch";

afterEach(cleanup);

describe("PlatformSwitch", () => {
  it("shows both platforms in a labelled radio group and checks the active one", () => {
    render(
      <PlatformSwitch
        value="android"
        onChange={mock(() => {})}
        errors={{ android: false, ios: false }}
      />,
    );

    expect(screen.getByRole("radiogroup", { name: "Platform" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Android" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "iOS" })).not.toBeChecked();
    expect(screen.queryByRole("img", { name: "has a problem to fix" })).toBeNull();
  });

  it("checks iOS when the value is iOS", () => {
    render(
      <PlatformSwitch
        value="ios"
        onChange={mock(() => {})}
        errors={{ android: false, ios: false }}
      />,
    );

    expect(screen.getByRole("radio", { name: "iOS" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Android" })).not.toBeChecked();
  });

  it("reports the selected platform when the admin chooses the other one", () => {
    const onChange = mock(() => {});
    const { rerender } = render(
      <PlatformSwitch
        value="android"
        onChange={onChange}
        errors={{ android: false, ios: false }}
      />,
    );

    fireEvent.click(screen.getByRole("radio", { name: "iOS" }));

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith("ios");

    rerender(
      <PlatformSwitch value="ios" onChange={onChange} errors={{ android: false, ios: false }} />,
    );
    fireEvent.click(screen.getByRole("radio", { name: "Android" }));
    expect(onChange).toHaveBeenLastCalledWith("android");
  });

  it("marks each platform that has a field error and leaves the clean one unmarked", () => {
    const { rerender } = render(
      <PlatformSwitch
        value="android"
        onChange={mock(() => {})}
        errors={{ android: true, ios: false }}
      />,
    );

    const marks = screen.getAllByRole("img", { name: "has a problem to fix" });
    expect(marks).toHaveLength(1);
    expect(screen.getByRole("radio", { name: "Android has a problem to fix" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "iOS" })).not.toBeChecked();

    rerender(
      <PlatformSwitch
        value="android"
        onChange={mock(() => {})}
        errors={{ android: false, ios: true }}
      />,
    );

    expect(screen.getAllByRole("img", { name: "has a problem to fix" })).toHaveLength(1);
    expect(screen.getByRole("radio", { name: "Android" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "iOS has a problem to fix" })).not.toBeChecked();
  });

  it("marks both platforms when both have field errors", () => {
    render(
      <PlatformSwitch
        value="ios"
        onChange={mock(() => {})}
        errors={{ android: true, ios: true }}
      />,
    );

    expect(screen.getAllByRole("img", { name: "has a problem to fix" })).toHaveLength(2);
  });
});
