import { useState } from "react";
import { ReplyGlyph } from "../configGlyphs";
import type { Review } from "../playApi";
import { timeAgo } from "../playFormat";
import { ReplyBox } from "./ReplyBox";
import { Stars } from "./Stars";
import styles from "./ReviewItem.module.css";

/** One review: who, when, where, what they said (plain React text), and our reply. */
export function ReviewItem({ review, index }: { review: Review; index: number }) {
  const [editing, setEditing] = useState(false);
  const initial = (review.author ?? "?").trim().charAt(0).toUpperCase() || "?";
  const meta = [
    review.versionName ? `v${review.versionName}` : null,
    review.device,
    review.androidVersion ? `Android API ${review.androidVersion}` : null,
    review.language,
  ].filter((m): m is string => m !== null && m !== "");

  return (
    <li className={styles.item} style={{ ["--i" as string]: Math.min(index, 8) }}>
      <div className={styles.head}>
        <span
          className={styles.avatar}
          aria-hidden="true"
          data-tone={review.stars <= 2 ? "low" : "ok"}
        >
          {initial}
        </span>
        <div className={styles.who}>
          <span className={styles.author}>{review.author ?? "A Google user"}</span>
          <span className={styles.when}>
            <Stars value={review.stars} />
            <span>{timeAgo(review.updatedAt)}</span>
          </span>
        </div>
        {review.replyText === null ? <span className={styles.waiting}>Needs a reply</span> : null}
      </div>
      {meta.length > 0 ? <p className={styles.meta}>{meta.join(" · ")}</p> : null}
      <p className={styles.text}>{review.text || "No text, rating only."}</p>
      {review.thumbsUp > 0 ? (
        <p className={styles.helpful}>
          {review.thumbsUp} {review.thumbsUp === 1 ? "person" : "people"} found this helpful
        </p>
      ) : null}

      {review.replyText !== null && !editing ? (
        <blockquote className={styles.reply}>
          <span className={styles.replyHead}>
            <ReplyGlyph size={16} />
            Our reply{review.replyUpdatedAt ? ` · ${timeAgo(review.replyUpdatedAt)}` : ""}
          </span>
          <p className={styles.replyText}>{review.replyText}</p>
          <button type="button" className={styles.link} onClick={() => setEditing(true)}>
            Edit reply
          </button>
        </blockquote>
      ) : null}

      {review.replyText === null || editing ? (
        <ReplyBox review={review} startOpen={editing} onDone={() => setEditing(false)} />
      ) : null}
    </li>
  );
}
