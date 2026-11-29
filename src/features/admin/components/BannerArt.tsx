// Hand-drawn banner art for the staff console pages. Each was made by its own
// research agent from a "soul" brief, one shared style: stroke line art, round
// caps, currentColor only (the banner sets the tint). Decorative: aria-hidden
// by the banner wrapper.
import type { ReactNode } from "react";
import styles from "./BannerArt.module.css";

function Art({ children }: { children: ReactNode }) {
  return (
    <svg
      className={styles.art}
      viewBox="0 0 320 140"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      focusable="false"
    >
      {children}
    </svg>
  );
}

export function InspectArt() {
  return (
    <Art>
      <path
        d="M92 46 q-1 -5 4 -5 h32 q4 0 4 5 l1 83 q0 6 -5 6 h-31 q-5 0 -5 -6 z"
        fill="currentColor"
        fillOpacity="0.15"
      />
      <path d="M107 48 h12" />
      <path d="M108 127 h9" />
      <path d="M133 72 C150 70 158 50 173 42" />
      <path d="M133 74 C170 80 215 68 252 56" />
      <path d="M133 77 C148 90 168 100 188 100" />
      <path d="M133 81 C170 118 215 126 245 112" />
      <path
        d="M174 16 l50 -1 q4 0 4 4 l-1 30 q0 4 -4 4 l-48 1 q-4 0 -4 -4 z"
        fill="currentColor"
        fillOpacity="0.2"
      />
      <path d="M190 28 a5 5 0 1 0 0.1 0" />
      <path d="M201 26 h18" />
      <path d="M201 34 h12" />
      <path d="M182 44 h36" />
      <path d="M254 30 l50 1 l-1 38 l-50 -1 z" fill="currentColor" fillOpacity="0.15" />
      <path d="M254 42 h50" />
      <path d="M265 26 v7" />
      <path d="M292 27 v7" />
      <path d="M268 57 l7 6 l14 -13" />
      <path
        d="M196 87 c-9 0 -12 8 -9 14 l9 13 l9 -13 c3 -6 0 -14 -9 -14 z"
        fill="currentColor"
        fillOpacity="0.25"
      />
      <path d="M196 96 a2.5 2.5 0 1 0 0.1 0" />
      <path d="M246 86 l58 -1 l1 40 l-59 1 z" />
      <path d="M248 121 l16 -16 l10 10 l8 -8 l20 14" />
      <path d="M290 96 a4 4 0 1 0 0.1 0" fill="currentColor" fillOpacity="0.3" />
    </Art>
  );
}

export function HelpArt() {
  return (
    <Art>
      <path d="M88 112C100 98 108 84 124 82C136 80 140 70 150 62" strokeDasharray="1 7" />
      <path d="M150 40L206 54L164 72L171 58Z" fill="currentColor" fillOpacity="0.2" />
      <path d="M171 58L206 54" />
      <path d="M171 58L176 66" />
      <path d="M276 28L303 30L302 57L275 55Z" fill="currentColor" fillOpacity="0.25" />
      <path d="M289 29L288 56M276 42L302 43" />
      <path d="M236 104C248 124 282 134 314 126" />
      <path d="M236 104C246 100 258 104 272 108C282 110 292 108 304 104" />
      <path d="M262 114C256 104 258 96 266 92C270 90 274 94 272 100" />
      <path d="M244 112C256 118 270 118 284 116" />
      <path d="M226 92C232 88 238 90 242 94" strokeDasharray="1 6" />
    </Art>
  );
}

export function ReportsArt() {
  return (
    <Art>
      <path d="M120 36 L235 24 L247 117 L129 133 Z" />
      <path d="M134 100 C150 93 165 101 182 95 S218 97 240 91" />
      <path d="M161 91 L163 67 L190 65 L192 91" fill="currentColor" fillOpacity="0.2" />
      <path d="M175 47 C198 43 207 66 201 82 C195 101 166 105 152 90 C139 76 149 53 172 48 C181 46 188 47 194 52" />
      <circle cx="237" cy="21" r="4.5" fill="currentColor" fillOpacity="0.3" />
      <path d="M226 85 L284 80 L289 128 L231 133 Z" fill="currentColor" fillOpacity="0.2" />
      <path d="M237 99 L275 96 M238 109 L269 107 M239 119 L257 118" />
      <path d="M246 87 L247 76 C248 69 261 70 260 78 L259 88" />
    </Art>
  );
}

export function DeletionArt() {
  return (
    <Art>
      <path d="M122 126 L119 52 Q119 46 125 46 L167 44 L178 54" />
      <path d="M122 126 L178 125" />
      <path d="M167 44 L168 53 L178 54" />
      <path d="M186 66 L187 77" />
      <path d="M187 90 L186 100" />
      <path d="M185 112 L185 122" />
      <path d="M132 68 L158 67" />
      <path d="M132 82 L164 81" />
      <path d="M132 96 L150 96" />
      <path d="M196 56 L205 52 L208 60 L199 64 Z" fill="currentColor" fillOpacity="0.2" />
      <path d="M200 82 L207 80 L208 87 L201 89 Z" fill="currentColor" fillOpacity="0.25" />
      <path d="M212 44 Q217 37 222 44 Q227 37 232 43" />
      <path d="M244 28 Q250 19 256 27 Q262 19 268 27" />
      <path d="M282 44 Q286 38 290 44 Q294 38 298 43" />
      <path d="M270 66 Q274 61 278 66 Q282 61 286 65" />
      <path
        d="M236 79 C249 78 258 90 257 101 C256 114 245 122 234 121 C221 120 214 109 215 98 C216 87 225 80 236 79 Z"
        fill="currentColor"
        fillOpacity="0.15"
      />
      <path d="M225 101 L233 109 L248 92" />
      <path d="M96 130 Q200 134 304 129" />
    </Art>
  );
}

export function AccountArt() {
  return (
    <Art>
      <path d="M12 131 C80 129 200 132 312 130" />
      <path d="M176 130 L173 21 Q222 14 268 22 L270 130" />
      <path d="M270 22 L297 31 L299 121 L270 130 Z" fill="currentColor" fillOpacity="0.2" />
      <path d="M290 76 L284 78" />
      <path d="M222 47 C228 47 232 52 231 57 C230 63 224 65 219 64 C214 62 213 55 216 50 C217 48 219 47 222 47 Z" />
      <path d="M222 66 L221 100" />
      <path d="M221 74 L210 96" />
      <path d="M221 74 L241 86" />
      <path d="M221 100 L211 126" />
      <path d="M221 100 L233 127" />
      <path d="M214 66 L221 82 L229 66" />
      <path d="M216 82 L227 83 L226 95 L216 94 Z" fill="currentColor" fillOpacity="0.3" />
      <path d="M193 128 L249 127 L254 135 L189 135 Z" fill="currentColor" fillOpacity="0.15" />
      <path d="M200 131 L240 131" />
      <path d="M146 81 C146 76 152 73 157 75 C162 77 163 84 159 88 C154 91 147 87 146 81 Z" />
      <path d="M153 81 L141 63" />
      <path d="M135 55 Q124 63 126 77" />
      <path d="M126 77 L124 70 M126 77 L132 73" />
    </Art>
  );
}
