import { TrendChart } from "../../components/TrendChart";
import type { PlayVitals, VitalsSeries } from "../playApi";
import { carryForward, lastValue, percent, shortDate } from "../playFormat";
import { Gauge } from "./Gauge";
import styles from "./VitalsBody.module.css";

/** Canvas can't read CSS variables, so the chart gets the resolved token values. */
function token(name: string): string {
  if (typeof window === "undefined") return "currentColor";
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || "currentColor";
}

/** Crash and ANR (28-day, user-perceived) against Play's bad-behaviour lines. Rendered inside a PlayCard. */
export function VitalsBody({ vitals }: { vitals: PlayVitals }) {
  const data = vitals.vitals.data;
  return (
    <div className={styles.wrap}>
      {data === null ? null : (
        <div className={styles.tiles}>
          <Gauge
            label="Crash rate"
            hint="Users who saw a crash, 28 days"
            value={lastValue(data.crash.daily.map((d) => d.rate28d))}
            threshold={vitals.thresholds.crash}
          />
          <Gauge
            label="ANR rate"
            hint="Users who saw the app freeze, 28 days"
            value={lastValue(data.anr.daily.map((d) => d.rate28d))}
            threshold={vitals.thresholds.anr}
          />
          <Stat
            label="Users sampled"
            value={formatCount(lastValue(data.crash.daily.map((d) => d.users)))}
            hint="On the latest day Google reported"
          />
          <Stat
            label="Slow starts"
            value={percent(data.slowStart)}
            hint={`Slow frames ${percent(data.slowRendering)}`}
          />
        </div>
      )}
      {data !== null ? (
        <Trend series={data.crash} anr={data.anr} threshold={vitals.thresholds.crash} />
      ) : null}
      {data !== null && data.crash.byVersion.length > 0 ? (
        <ByVersion crash={data.crash} anr={data.anr} />
      ) : null}
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className={styles.stat}>
      <span className={styles.statLabel}>{label}</span>
      <span className={styles.statValue}>{value}</span>
      <span className={styles.statHint}>{hint}</span>
    </div>
  );
}

function Trend({
  series,
  anr,
  threshold,
}: {
  series: VitalsSeries;
  anr: VitalsSeries;
  threshold: number;
}) {
  const days = series.daily;
  if (days.length < 2) return null;
  const crash = carryForward(days.map((d) => d.rate28d)).map((v) => v * 100);
  const anrLine = carryForward(anr.daily.map((d) => d.rate28d)).map((v) => v * 100);
  const first = days[0];
  const last = days[days.length - 1];
  return (
    <figure className={styles.chartFigure}>
      <figcaption className={styles.chartCaption}>
        <span className={styles.legendCrash}>Crash rate</span>
        <span className={styles.legendAnr}>ANR rate</span>
        <span className={styles.legendLine}>Crash threshold {percent(threshold)}</span>
      </figcaption>
      <div className={styles.chartBox}>
        <TrendChart
          ariaLabel={`Crash and ANR rate over the last ${days.length} days, in percent`}
          series={[
            {
              key: "crash",
              label: "Crash %",
              color: token("--color-primary"),
              values: crash,
              area: true,
            },
            { key: "anr", label: "ANR %", color: token("--color-warning"), values: anrLine },
            {
              key: "line",
              label: "Threshold %",
              color: token("--color-danger"),
              values: days.map(() => threshold * 100),
              dashed: true,
            },
          ]}
        />
      </div>
      <div className={styles.axis}>
        {first ? <span>{shortDate(first.date)}</span> : null}
        {last ? <span>{shortDate(last.date)}</span> : null}
      </div>
    </figure>
  );
}

function ByVersion({ crash, anr }: { crash: VitalsSeries; anr: VitalsSeries }) {
  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <caption className={styles.tableCaption}>By build, last 7 days</caption>
        <thead>
          <tr>
            <th scope="col" className={styles.th}>
              Build
            </th>
            <th scope="col" className={styles.thNum}>
              Crash
            </th>
            <th scope="col" className={styles.thNum}>
              ANR
            </th>
            <th scope="col" className={styles.thNum}>
              Users
            </th>
          </tr>
        </thead>
        <tbody>
          {crash.byVersion.map((v) => (
            <tr key={v.versionCode} className={styles.row}>
              <td className={styles.td}>{v.versionCode}</td>
              <td className={styles.tdNum}>{percent(v.rate)}</td>
              <td className={styles.tdNum}>
                {percent(anr.byVersion.find((a) => a.versionCode === v.versionCode)?.rate ?? null)}
              </td>
              <td className={styles.tdNum}>{formatCount(v.users)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function formatCount(n: number | null): string {
  return n === null ? "—" : n.toLocaleString("en-IN");
}
