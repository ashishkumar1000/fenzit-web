import { afterEach, beforeEach, describe, expect, it, mock } from "bun:test";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider, type ActionFunctionArgs } from "react-router";
import type { ProfileActionResult } from "./profileAction";
import { ProfileBrandCard } from "./ProfileBrandCard";

/**
 * The owner's organisation logo card: picking a file previews it locally and
 * posts the upload, a failed upload falls back to the saved logo (never a
 * phantom preview), and Remove posts the removal. The preview object URL must
 * be revoked so repeated picks do not leak.
 */

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

function renderBrand(
  action: (args: ActionFunctionArgs) => Promise<ProfileActionResult>,
  logoUrl: string | null = null,
) {
  const router = createMemoryRouter(
    [
      {
        path: "/admin/settings",
        element: <ProfileBrandCard companyName="Rao Sharma Electricals" logoUrl={logoUrl} />,
        action,
      },
    ],
    { initialEntries: ["/admin/settings"] },
  );
  render(<RouterProvider router={router} />);
}

function fileInput(): HTMLInputElement {
  return document.querySelector('input[type="file"]') as HTMLInputElement;
}

function pick(
  file: File | null = new File([new Uint8Array([1, 2])], "logo.png", {
    type: "image/png",
  }),
): void {
  fireEvent.change(fileInput(), { target: { files: file === null ? [] : [file] } });
}

let created: string[] = [];
let revoked: string[] = [];
const realCreate = URL.createObjectURL;
const realRevoke = URL.revokeObjectURL;

beforeEach(() => {
  created = [];
  revoked = [];
  URL.createObjectURL = ((_blob: Blob) => {
    const url = `blob:preview-${created.length + 1}`;
    created.push(url);
    return url;
  }) as typeof URL.createObjectURL;
  URL.revokeObjectURL = ((url: string) => {
    revoked.push(url);
  }) as typeof URL.revokeObjectURL;
});

afterEach(() => {
  URL.createObjectURL = realCreate;
  URL.revokeObjectURL = realRevoke;
  cleanup();
});

describe("ProfileBrandCard: empty and saved logo states", () => {
  it("shows the empty well, the owner pill and initials in the console preview", () => {
    renderBrand(async () => ({ kind: "profile", state: "done", section: "logo" }));

    expect(screen.getByRole("heading", { name: "Brand" })).toBeInTheDocument();
    expect(screen.getByText("Owner only")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add organisation logo" })).toBeInTheDocument();
    expect(screen.getByText("RS")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
    expect(fileInput()).toHaveAttribute("accept", "image/png,image/jpeg");
    expect(fileInput()).toHaveAttribute("aria-hidden", "true");
    const click = mock(() => {});
    fileInput().click = click;
    fireEvent.click(screen.getByRole("button", { name: "Add organisation logo" }));
    expect(click).toHaveBeenCalledTimes(1);
  });

  it("does nothing when the file picker closes without a file", () => {
    renderBrand(async () => ({ kind: "profile", state: "done", section: "logo" }));
    pick(null);
    expect(created).toEqual([]);
    expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
  });

  it("shows a saved logo as Replace and falls back to initials when the image breaks", () => {
    const saved = "https://cdn.test/logo.png";
    renderBrand(async () => ({ kind: "profile", state: "done", section: "logo" }), saved);

    expect(screen.getByRole("button", { name: "Replace organisation logo" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Remove" })).toBeInTheDocument();
    const image = document.querySelector(`img[src="${saved}"]`);
    expect(image).not.toBeNull();
    fireEvent.error(image as HTMLImageElement);

    expect(document.querySelector(`img[src="${saved}"]`)).toBeNull();
    expect(screen.getByText("RS")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Remove" })).toBeInTheDocument();
  });
});

describe("ProfileBrandCard: picking, uploading and removing", () => {
  it("previews the picked file, posts it, and shows Saving… then Logo saved.", async () => {
    const gate = deferred<ProfileActionResult>();
    const form = deferred<FormData>();
    renderBrand(async ({ request }) => {
      form.resolve(await request.formData());
      return gate.promise;
    });

    pick();

    const replace = await screen.findByRole("button", { name: "Replace organisation logo" });
    expect(replace).toBeDisabled();
    expect(replace).toHaveAttribute("aria-busy", "true");
    expect(screen.getByText("Saving…")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Remove" })).toBeDisabled();
    expect(document.querySelector('img[src="blob:preview-1"]')).not.toBeNull();

    const received = await form.promise;
    expect(received.get("intent")).toBe("profile-logo");
    expect((received.get("logo") as File).name).toBe("logo.png");

    gate.resolve({ kind: "profile", state: "done", section: "logo" });
    expect(await screen.findByText("Logo saved.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Replace organisation logo" })).toBeEnabled();
  });

  it("replaces a previous preview, revoking the old blob URL", async () => {
    renderBrand(async () => ({ kind: "profile", state: "done", section: "logo" }));

    pick();
    expect(created).toEqual(["blob:preview-1"]);
    await waitFor(() => expect(screen.getByRole("button", { name: "Remove" })).toBeEnabled());
    pick(new File([new Uint8Array([3])], "second.png", { type: "image/png" }));

    expect(created).toEqual(["blob:preview-1", "blob:preview-2"]);
    expect(revoked).toEqual(["blob:preview-1"]);
    expect(document.querySelector('img[src="blob:preview-2"]')).not.toBeNull();
    await waitFor(() => expect(screen.getByRole("button", { name: "Remove" })).toBeEnabled());
  });

  it("falls back to the saved logo on a refused upload and focuses the alert", async () => {
    const saved = "https://cdn.test/saved-logo.png";
    renderBrand(
      async () => ({
        kind: "profile",
        state: "error",
        section: "logo",
        message: "Choose a PNG or JPG image up to 2 MB.",
      }),
      saved,
    );

    pick();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Choose a PNG or JPG image up to 2 MB.");
    expect(document.activeElement).toBe(alert);
    // The local preview disappears in favour of the saved logo.
    expect(document.querySelector('img[src="blob:preview-1"]')).toBeNull();
    expect(document.querySelector(`img[src="${saved}"]`)).not.toBeNull();
    expect(screen.getByRole("button", { name: "Remove" })).toBeInTheDocument();
  });

  it("revokes the preview and posts the removal intent on Remove", async () => {
    const form = deferred<FormData>();
    renderBrand(async ({ request }) => {
      const body = await request.formData();
      if (body.get("intent") === "profile-logo-remove") form.resolve(body);
      return { kind: "profile", state: "done", section: "logo" };
    });

    pick();
    expect(document.querySelector('img[src="blob:preview-1"]')).not.toBeNull();
    await waitFor(() => expect(screen.getByRole("button", { name: "Remove" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));

    expect(revoked).toEqual(["blob:preview-1"]);
    expect(await screen.findByText("Logo saved.")).toBeInTheDocument();
    const received = await form.promise;
    expect(received.get("intent")).toBe("profile-logo-remove");
    expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
  });

  it("ignores an outcome from another section", async () => {
    renderBrand(async () => ({
      kind: "profile",
      state: "error",
      section: "company",
      message: "Not the logo card",
    }));
    pick();
    await waitFor(() => expect(screen.getByRole("button", { name: "Remove" })).toBeEnabled());
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByText("Logo saved.")).toBeNull();
  });
});
