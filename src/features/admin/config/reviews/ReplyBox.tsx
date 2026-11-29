import { useState } from "react";
import { useFetcher, useLocation } from "react-router";
import { ReplyGlyph } from "../configGlyphs";
import type { Review } from "../playApi";
import type { PlayActionData } from "../playActions";
import { normaliseReply, REPLY_MAX, replyError } from "../reviewsQuery";
import styles from "./ReplyBox.module.css";

/**
 * Collapsed "Reply" button that opens a textarea with a counter. Sent through
 * a fetcher; the action's revalidation reloads the list with the saved reply.
 */
export function ReplyBox({
  review,
  startOpen,
  onDone,
}: {
  review: Review;
  startOpen: boolean;
  onDone: () => void;
}) {
  const fetcher = useFetcher<PlayActionData>();
  const location = useLocation();
  const [open, setOpen] = useState(startOpen);
  const [text, setText] = useState(review.replyText ?? "");
  const [tried, setTried] = useState(false);

  const sending = fetcher.state !== "idle";
  const result = fetcher.data?.kind === "reply" ? fetcher.data : undefined;
  const length = normaliseReply(text).length;
  const problem = replyError(text);
  const id = `reply-${review.reviewId.replace(/\W/g, "")}`;

  if (!open) {
    return (
      <button type="button" className={styles.open} onClick={() => setOpen(true)}>
        <ReplyGlyph size={18} />
        Reply
      </button>
    );
  }

  const send = () => {
    setTried(true);
    if (problem !== null) return;
    fetcher.submit(
      { intent: "reply", reviewId: review.reviewId, replyText: normaliseReply(text) },
      { method: "post", action: `${location.pathname}${location.search}` },
    );
  };

  const near = length > REPLY_MAX - 40;
  return (
    <div className={styles.box}>
      <div className={styles.fieldWrap}>
        <label className={styles.floatLabel} htmlFor={id}>
          {review.replyText === null ? "Your reply" : "Edit your reply"} — it is public on Google
          Play
        </label>
        <textarea
          id={id}
          className={styles.textarea}
          rows={3}
          value={text}
          disabled={sending}
          onChange={(e) => setText(e.target.value)}
          aria-invalid={tried && problem !== null ? true : undefined}
          aria-describedby={`${id}-count ${id}-msg`}
        />
      </div>
      <div className={styles.row}>
        <span
          id={`${id}-count`}
          className={length > REPLY_MAX ? styles.countOver : near ? styles.countNear : styles.count}
          aria-live={near ? "polite" : "off"}
        >
          {length} / {REPLY_MAX}
        </span>
        <div className={styles.actions}>
          <button
            type="button"
            className={styles.cancel}
            disabled={sending}
            onClick={() => {
              setOpen(false);
              setText(review.replyText ?? "");
              setTried(false);
              onDone();
            }}
          >
            Cancel
          </button>
          <button type="button" className={styles.send} disabled={sending} onClick={send}>
            {sending ? "Sending…" : "Send reply"}
          </button>
        </div>
      </div>
      <p
        id={`${id}-msg`}
        className={styles.msg}
        role={result?.state === "error" ? "alert" : undefined}
      >
        {tried && problem !== null ? problem : result?.state === "error" ? result.message : ""}
      </p>
    </div>
  );
}
