import { ApiError } from "../../../services/api";
import { messageForError } from "../../../utils/errorMessages";

/**
 * A file-level 400 carries the BE's plain message in `body.message` (the parse
 * route sends it that way). Show it as-is; any other failure uses the code map.
 */
export function parseErrorText(error: unknown): string {
  if (error instanceof ApiError && error.status === 400) {
    const body = error.body;
    if (
      typeof body === "object" &&
      body !== null &&
      "message" in body &&
      typeof body.message === "string" &&
      body.message.trim() !== ""
    ) {
      return body.message;
    }
  }
  return messageForError(error);
}
