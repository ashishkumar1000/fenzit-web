import { InfoTip } from "./InfoTip";
import styles from "./FixTip.module.css";

/** The "i" beside "Fix with a new line", in very simple words. */
export function FixTip() {
  return (
    <InfoTip label="What does Fix with a new line mean?" title="What is Fix with a new line?">
      <span>
        This money is <b>already paid</b>, so you cannot change it now. If the amount was wrong, add
        a <b>new line</b> for the same employee to cover the difference. The old line stays as it
        is.
      </span>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">What happened</th>
            <th scope="col">What to type in the new line</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">Paid ₹5,000, but should have paid ₹6,000</th>
            <td>
              <span className={styles.yes}>5000 (₹1,000 more)</span>
            </td>
          </tr>
          <tr>
            <th scope="row">Paid ₹5,000, but should have paid ₹4,000</th>
            <td>
              <span className={styles.no}>-1000 (₹1,000 less)</span>
            </td>
          </tr>
        </tbody>
      </table>
      <small>
        Nothing is saved until you press Save. The new line goes in this month&rsquo;s salary.
      </small>
    </InfoTip>
  );
}
