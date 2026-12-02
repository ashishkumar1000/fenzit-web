import { useRef, useState } from "react";
import { useFetcher } from "react-router";
import { Check, ImagePlus, Pencil } from "lucide-react";
import type { ProfileActionResult } from "./profileAction";
import { focusOnMount } from "./focusOnMount";
import styles from "./ProfileBrandCard.module.css";

function initialsOf(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

/**
 * The organisation logo: a dashed well that opens the picker, an instant local
 * preview, and a miniature console row showing how the logo will actually
 * appear. The upload starts on pick (it is its own resource); Remove clears it.
 */
export function ProfileBrandCard({
  companyName,
  logoUrl,
}: {
  companyName: string;
  logoUrl: string | null;
}) {
  const fetcher = useFetcher<ProfileActionResult>();
  const inputRef = useRef<HTMLInputElement>(null);
  const previewUrl = useRef<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [brokenSrc, setBrokenSrc] = useState<string | null>(null);
  const busy = fetcher.state !== "idle";
  const result = fetcher.data;
  const done = result?.kind === "profile" && result.state === "done" && result.section === "logo";
  const error =
    result?.kind === "profile" && result.state === "error" && result.section === "logo"
      ? result.message
      : null;

  // A refused upload falls back to the saved logo: the local blob preview
  // would otherwise show a logo the company does not have.
  const src = error !== null ? logoUrl : (preview ?? logoUrl);
  const showImage = src !== null && brokenSrc !== src;

  const releasePreview = () => {
    if (previewUrl.current !== null) {
      URL.revokeObjectURL(previewUrl.current);
      previewUrl.current = null;
    }
    setPreview(null);
  };

  const pick = (file: File | undefined) => {
    if (file === undefined) return;
    releasePreview();
    const local = URL.createObjectURL(file);
    previewUrl.current = local;
    setPreview(local);
    const body = new FormData();
    body.set("intent", "profile-logo");
    body.set("logo", file);
    void fetcher.submit(body, { method: "post", encType: "multipart/form-data" });
  };

  const remove = () => {
    releasePreview();
    const body = new FormData();
    body.set("intent", "profile-logo-remove");
    void fetcher.submit(body, { method: "post" });
  };

  return (
    <section className={styles.card} aria-labelledby="profile-brand-title">
      <div className={styles.cardHead}>
        <div className={styles.cardTitleRow}>
          <h3 id="profile-brand-title" className={styles.cardTitle}>
            Brand
          </h3>
          <span className={styles.pill}>Owner only</span>
        </div>
        <p className={styles.cardHelp}>
          This logo appears in the console. Reports and payslips will use it next.
        </p>
      </div>

      <div className={styles.body}>
        <div className={styles.logoRow}>
          <div className={styles.wellColumn}>
            <input
              ref={inputRef}
              type="file"
              accept="image/png,image/jpeg"
              className={styles.fileInput}
              tabIndex={-1}
              aria-hidden="true"
              onChange={(event) => {
                pick(event.currentTarget.files?.[0]);
                event.currentTarget.value = "";
              }}
            />
            <button
              type="button"
              className={`${styles.well}${showImage ? ` ${styles.wellFilled}` : ""}`}
              onClick={() => inputRef.current?.click()}
              disabled={busy}
              aria-label={showImage ? "Replace organisation logo" : "Add organisation logo"}
              aria-busy={busy ? true : undefined}
            >
              {showImage ? (
                <>
                  <img
                    src={src ?? ""}
                    alt=""
                    className={styles.logoImage}
                    onError={() => setBrokenSrc(src)}
                  />
                  <span className={styles.wellOverlay} aria-hidden="true">
                    {busy ? (
                      <span className={styles.overlayText}>Saving…</span>
                    ) : (
                      <>
                        <Pencil size={18} strokeWidth={1.75} />
                        <span className={styles.overlayText}>Replace</span>
                      </>
                    )}
                  </span>
                  {!busy ? (
                    <span className={styles.wellBadge} aria-hidden="true">
                      <Pencil size={11} strokeWidth={2} />
                    </span>
                  ) : null}
                </>
              ) : (
                <span className={styles.wellEmpty} aria-hidden="true">
                  <ImagePlus size={22} strokeWidth={1.5} />
                  <span className={styles.overlayText}>Add logo</span>
                </span>
              )}
            </button>
            <div className={styles.actions}>
              {logoUrl !== null || preview !== null ? (
                <button
                  type="button"
                  className={`${styles.linkButton} ${styles.danger}`}
                  onClick={remove}
                  disabled={busy}
                >
                  Remove
                </button>
              ) : null}
            </div>
            <p className={styles.help}>PNG or JPG, up to 2 MB</p>
          </div>

          <div className={styles.previewColumn}>
            <p className={styles.previewLabel}>Your logo in the console</p>
            <div className={styles.previewCard} aria-hidden="true">
              <span className={styles.previewLogo}>
                {showImage ? (
                  <img src={src ?? ""} alt="" className={styles.previewImage} />
                ) : (
                  initialsOf(companyName)
                )}
              </span>
              <span className={styles.previewText}>
                <span className={styles.previewName}>{companyName}</span>
                <span className={styles.previewSub}>Fenzit console</span>
              </span>
            </div>
          </div>
        </div>

        {done ? (
          <p className={styles.saved} role="status">
            <Check size={14} aria-hidden="true" /> Logo saved.
          </p>
        ) : null}
        {error !== null ? (
          <p ref={focusOnMount} tabIndex={-1} className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </section>
  );
}
