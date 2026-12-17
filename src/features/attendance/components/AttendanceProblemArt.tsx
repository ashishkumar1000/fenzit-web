import styles from "./AttendanceProblemArt.module.css";

/**
 * Decorative scene for the problem section: the paper register stays at the
 * office while chat messages, month-end tiles and record slips scatter. It
 * carries no information on its own, so screen readers skip it.
 */
export function AttendanceProblemArt() {
  return (
    <svg
      className={styles.art}
      xmlns="http://www.w3.org/2000/svg"
      width={480}
      height={360}
      viewBox="0 0 480 360"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <g strokeLinecap="round" strokeLinejoin="round">
        <circle cx="242" cy="180" r="142" fill="var(--art-tint)" />
        <circle cx="440" cy="54" r="12" fill="var(--art-tint)" />

        <ellipse cx="140" cy="288" rx="82" ry="9" fill="var(--art-surface)" />

        <g transform="rotate(-6 130 170)">
          <rect x="60" y="64" width="140" height="212" rx="18" fill="var(--art-ink)" />
          <path d="M88 86V254" stroke="var(--art-tint)" strokeWidth="3" />
          <circle cx="74" cy="108" r="4" fill="var(--art-paper)" />
          <circle cx="74" cy="170" r="4" fill="var(--art-paper)" />
          <circle cx="74" cy="232" r="4" fill="var(--art-paper)" />

          <rect x="98" y="90" width="88" height="154" rx="12" fill="var(--art-paper)" />
          <rect x="111" y="103" width="12" height="7" rx="3.5" fill="var(--art-ink)" />
          <rect x="136" y="103" width="13" height="7" rx="3.5" fill="var(--art-ink)" />
          <rect x="161" y="103" width="12" height="7" rx="3.5" fill="var(--art-ink)" />

          <path
            d="M106 120H178M106 145H178M106 170H178M106 195H178M106 220H178"
            stroke="var(--art-ink)"
            strokeWidth="3"
          />
          <path d="M130 120V220M154 120V220" stroke="var(--art-ink)" strokeWidth="3" />

          <rect x="108.5" y="129" width="17" height="7" rx="3.5" fill="var(--art-ink)" />
          <path d="M136 132.5L140 136.5L148 127.5" stroke="var(--art-ink)" strokeWidth="3.6" />
          <path d="M162 132.5L166 136.5L174 127.5" stroke="var(--art-ink)" strokeWidth="3.6" />

          <rect x="108.5" y="154" width="17" height="7" rx="3.5" fill="var(--art-ink)" />
          <path d="M136 157.5L140 161.5L148 152.5" stroke="var(--art-ink)" strokeWidth="3.6" />
          <rect x="158.5" y="148.5" width="18" height="18" rx="6" fill="var(--art-warn-tint)" />
          <path
            d="M163.5 153.5L171.5 161.5M171.5 153.5L163.5 161.5"
            stroke="var(--art-warn)"
            strokeWidth="2.8"
          />

          <rect x="108.5" y="179" width="17" height="7" rx="3.5" fill="var(--art-ink)" />
          <path d="M136 182.5L140 186.5L148 177.5" stroke="var(--art-ink)" strokeWidth="3.6" />
          <path d="M162 182.5L166 186.5L174 177.5" stroke="var(--art-ink)" strokeWidth="3.6" />

          <rect x="108.5" y="204" width="17" height="7" rx="3.5" fill="var(--art-ink)" />
          <path d="M136 207.5L140 211.5L148 202.5" stroke="var(--art-ink)" strokeWidth="3.6" />
          <path d="M162 207.5L166 211.5L174 202.5" stroke="var(--art-ink)" strokeWidth="3.6" />
        </g>

        <g transform="rotate(-3 307 84)">
          <path
            d="M264 48H350A22 22 0 0 1 372 70V84A22 22 0 0 1 350 106H296L272 126C266 131 258 127 260 119L264 106A22 22 0 0 1 242 84V70A22 22 0 0 1 264 48Z"
            fill="var(--art-ink)"
          />
          <rect x="264" y="66" width="68" height="9" rx="4.5" fill="var(--art-paper)" />
          <rect x="264" y="81" width="42" height="8" rx="4" fill="var(--art-tint)" />
        </g>

        <g transform="rotate(5 398 136)">
          <path
            d="M371 110H425A19 19 0 0 1 444 129V138A19 19 0 0 1 425 157H410L416 172C418 177 412 180 408 176L389 157H371A19 19 0 0 1 352 138V129A19 19 0 0 1 371 110Z"
            fill="var(--art-surface)"
            stroke="var(--art-ink)"
            strokeWidth="4.5"
          />
          <rect x="370" y="126" width="44" height="8" rx="4" fill="var(--art-ink)" />
          <rect x="370" y="140" width="28" height="7" rx="3.5" fill="var(--art-tint)" />
        </g>

        <g transform="rotate(-4 251 162)">
          <path
            d="M240 142H262A18 18 0 0 1 280 160V164A18 18 0 0 1 262 182H252L240 192C236 195 232 192 234 187L238 182H240A18 18 0 0 1 222 164V160A18 18 0 0 1 240 142Z"
            fill="var(--art-tint)"
            stroke="var(--art-surface)"
            strokeWidth="9"
          />
          <path
            d="M240 142H262A18 18 0 0 1 280 160V164A18 18 0 0 1 262 182H252L240 192C236 195 232 192 234 187L238 182H240A18 18 0 0 1 222 164V160A18 18 0 0 1 240 142Z"
            fill="var(--art-tint)"
            stroke="var(--art-ink)"
            strokeWidth="4"
          />
          <circle cx="242" cy="162" r="3.7" fill="var(--art-ink)" />
          <circle cx="252" cy="162" r="3.7" fill="var(--art-ink)" />
          <circle cx="262" cy="162" r="3.7" fill="var(--art-ink)" />
        </g>

        <g transform="rotate(4 363 255)">
          <rect x="316" y="184" width="8" height="26" rx="4" fill="var(--art-ink)" />
          <rect x="400" y="184" width="8" height="26" rx="4" fill="var(--art-ink)" />

          <rect x="290" y="196" width="146" height="118" rx="18" fill="var(--art-surface)" />
          <path
            d="M308 196H418A18 18 0 0 1 436 214V226H290V214A18 18 0 0 1 308 196Z"
            fill="var(--art-tint)"
          />
          <path d="M290 226H436" stroke="var(--art-ink)" strokeWidth="4" />
          <rect
            x="290"
            y="196"
            width="146"
            height="118"
            rx="18"
            stroke="var(--art-ink)"
            strokeWidth="4.5"
          />

          <rect x="308" y="206" width="44" height="8" rx="4" fill="var(--art-ink)" />
          <circle cx="416" cy="210" r="5" fill="var(--art-ink)" />

          <rect x="307" y="239" width="22" height="16" rx="5" fill="var(--art-ink)" />
          <rect x="337" y="239" width="22" height="16" rx="5" fill="var(--art-tint)" />
          <rect x="367" y="239" width="22" height="16" rx="5" fill="var(--art-tint)" />
          <rect x="397" y="239" width="22" height="16" rx="5" fill="var(--art-ink)" />

          <rect x="307" y="262" width="22" height="16" rx="5" fill="var(--art-tint)" />
          <rect x="337" y="262" width="22" height="16" rx="5" fill="var(--art-ink)" />
          <rect
            x="367"
            y="262"
            width="22"
            height="16"
            rx="5"
            stroke="var(--art-ink)"
            strokeWidth="3"
            strokeDasharray="4 5"
          />
          <rect x="397" y="262" width="22" height="16" rx="5" fill="var(--art-tint)" />

          <rect x="307" y="285" width="22" height="16" rx="5" fill="var(--art-ink)" />
          <rect x="337" y="285" width="22" height="16" rx="5" fill="var(--art-tint)" />
          <rect x="367" y="285" width="22" height="16" rx="5" fill="var(--art-ink)" />
          <rect x="397" y="285" width="22" height="16" rx="5" fill="var(--art-tint)" />
        </g>

        <g transform="rotate(-12 245 283)">
          <rect
            x="230"
            y="268"
            width="30"
            height="30"
            rx="9"
            fill="var(--art-warn-tint)"
            stroke="var(--art-warn)"
            strokeWidth="3.5"
          />
          <path d="M239 277L251 289M251 277L239 289" stroke="var(--art-warn)" strokeWidth="3.5" />
        </g>
      </g>
    </svg>
  );
}
