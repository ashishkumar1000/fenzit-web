import { describe, expect, it } from "bun:test";
import { ApiError } from "../../../services/api";
import { parseErrorText } from "./parseErrorText";

// A file-level parse refusal carries the BE's plain sentence in body.message;
// every other failure still goes through the error-code map, never raw text.

describe("parseErrorText", () => {
  it("shows a 400's body.message verbatim", () => {
    const error = new ApiError(400, "Request failed with status 400", undefined, {
      message: "This template is out of date. Download it again.",
    });
    expect(parseErrorText(error)).toBe("This template is out of date. Download it again.");
  });

  it("falls back to the error-code map when a 400 has no usable body sentence", () => {
    const noMessage = new ApiError(400, "bad", "VALIDATION_ERROR", {
      error_code: "VALIDATION_ERROR",
    });
    expect(parseErrorText(noMessage)).toBe("Please correct the highlighted details and try again.");
    const emptyMessage = new ApiError(400, "bad", "VALIDATION_ERROR", { message: "" });
    expect(parseErrorText(emptyMessage)).toBe(
      "Please correct the highlighted details and try again.",
    );
    const blankMessage = new ApiError(400, "bad", undefined, { message: "   " });
    expect(parseErrorText(blankMessage)).toBe("Something went wrong. Please try again.");
    const blankWithCode = new ApiError(400, "bad", "VALIDATION_ERROR", { message: " \n\t " });
    expect(parseErrorText(blankWithCode)).toBe(
      "Please correct the highlighted details and try again.",
    );
    const nonString = new ApiError(400, "bad", undefined, { message: 42 });
    expect(parseErrorText(nonString)).toBe("Something went wrong. Please try again.");
    const noBody = new ApiError(400, "bad");
    expect(parseErrorText(noBody)).toBe("Something went wrong. Please try again.");
  });

  it("never uses a 500's body.message, only the code map", () => {
    const error = new ApiError(500, "developer text", "INTERNAL_ERROR", {
      message: "developer text",
    });
    expect(parseErrorText(error)).toBe("Something went wrong. Please try again in a few moments.");
  });

  it("maps a non-Api failure to the generic sentence", () => {
    expect(parseErrorText(new Error("network"))).toBe("Something went wrong. Please try again.");
    expect(parseErrorText(null)).toBe("Something went wrong. Please try again.");
  });
});
