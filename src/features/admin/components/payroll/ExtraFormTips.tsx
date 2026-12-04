import { InfoTip } from "./InfoTip";
import styles from "./ExtraFormTips.module.css";

/** The "i" explanations in the Add extra payment form, in very simple words. */

export function AmountTip() {
  return (
    <InfoTip label="How do I enter the amount?" title="How to enter the amount">
      <span>
        Type how many rupees. To <b>cut money from the salary</b>, put a <b>minus (-)</b> in front.
      </span>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">You type</th>
            <th scope="col">What it is</th>
            <th scope="col">Salary</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">5000</th>
            <td>
              <span className={styles.yes}>Extra pay</span>
            </td>
            <td>₹5,000 more</td>
          </tr>
          <tr>
            <th scope="row">-500</th>
            <td>
              <span className={styles.no}>Cut</span>
            </td>
            <td>₹500 less</td>
          </tr>
        </tbody>
      </table>
      <small>
        Use a cut for things like a salary advance taken earlier. We will ask you to confirm. You
        cannot cut more than the pay of that month. Put the rest in next month.
      </small>
    </InfoTip>
  );
}

export function WageTip() {
  return (
    <InfoTip label="What does this option mean?" title="Should I tick this box?">
      <span>
        Tick it only if you are giving <b>old salary that was not paid earlier</b>. <b>PF</b> is
        Provident Fund, a small amount cut from salary for the employee&rsquo;s savings.
      </span>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Payment</th>
            <th scope="col">Tick?</th>
            <th scope="col">PF cut?</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">Old salary not paid, missed days, pay rise from an earlier month</th>
            <td>
              <span className={styles.yes}>Yes</span>
            </td>
            <td>
              <span className={styles.yes}>Yes</span>
            </td>
          </tr>
          <tr>
            <th scope="row">Bonus, incentive, overtime</th>
            <td>
              <span className={styles.no}>No</span>
            </td>
            <td>
              <span className={styles.no}>No</span>
            </td>
          </tr>
        </tbody>
      </table>
      <small>Not sure? Leave it empty. Most of the time it is a bonus.</small>
    </InfoTip>
  );
}
