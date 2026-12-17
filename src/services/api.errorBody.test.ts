import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { ApiError, apiFetch } from "./api";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  setRespond,
  useApiBase,
} from "../testing/fetchMock";

// A failed response whose JSON body is a primitive (null, string, number) is
// not an error envelope: apiFetch still throws the status error, with no code
// and no body invented from the primitive.

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());
beforeEach(() => installFetchMock());
afterEach(() => restoreFetchMock());

describe("apiFetch: primitive error bodies", () => {
  it("treats a JSON null error body as no envelope", async () => {
    setRespond(() => jsonResponse(null, 502));

    let thrown: unknown;
    try {
      await apiFetch("/api/v1/anything");
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(ApiError);
    expect((thrown as ApiError).status).toBe(502);
    expect((thrown as ApiError).errorCode).toBeUndefined();
    expect((thrown as ApiError).body).toBeUndefined();
  });

  it("treats a JSON string error body as no envelope and keeps the status", async () => {
    setRespond(() => jsonResponse("gateway down", 503));

    let thrown: unknown;
    try {
      await apiFetch("/api/v1/anything");
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(ApiError);
    expect((thrown as ApiError).status).toBe(503);
    expect((thrown as ApiError).errorCode).toBeUndefined();
    expect((thrown as ApiError).body).toBeUndefined();
  });
});
