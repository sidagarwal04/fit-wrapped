import { Flame, Footprints } from "lucide-react";
import type { Copy } from "../lib/copy";

export function Brand() {
  return <>
    <svg aria-hidden="true" viewBox="0 0 44 40" width="40" fill="none" strokeWidth="7" strokeLinecap="round">
      <path d="M22 35 7 20C-3 9 11-2 20 7l2 2" stroke="#4285f4"/>
      <path d="M22 9l2-2c9-9 23 2 13 13L22 35" stroke="#0cb681"/>
      <path d="m12 17 5 5 12-12" stroke="#ffb700"/>
      <path d="m12 17 5 5" stroke="#fc6156"/>
    </svg>Fit Wrapped
  </>;
}

export function Google() {
  return <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24">
    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.09-1.92 3.27-4.74 3.27-8.1Z"/>
    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z"/>
    <path fill="#FBBC05" d="M5.84 14.1a6.62 6.62 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88Z"/>
    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15A10.54 10.54 0 0 0 12 1a11 11 0 0 0-9.82 6.06L5.84 9.9C6.71 7.3 9.14 5.38 12 5.38Z"/>
  </svg>;
}

export function Athlete({t, locale}: {t: Copy; locale: string}) {
  return <div className="athlete" aria-hidden="true">
    <svg viewBox="0 0 600 530" fill="none" width="100%">
      <defs>
        <linearGradient id="blue" x1="0" y1="0" x2="1" y2=".8">
          <stop stopColor="#79beff"/><stop offset="1" stopColor="#1466f7"/>
        </linearGradient>
        <linearGradient id="shorts" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#253765"/><stop offset="1" stopColor="#0c1839"/>
        </linearGradient>
      </defs>
      <circle cx="298" cy="265" r="203" fill="#eff6ff"/>
      <g strokeLinecap="round">
        <circle cx="298" cy="265" r="207" stroke="#e7f0ff" strokeWidth="38"/>
        <circle cx="298" cy="265" r="207" stroke="url(#blue)" strokeWidth="38" strokeDasharray="1042 1301" transform="rotate(-67 298 265)"/>
        <circle cx="298" cy="265" r="156" stroke="#d8f3e8" strokeWidth="35"/>
        <circle cx="298" cy="265" r="156" stroke="#11bf8b" strokeWidth="35" strokeDasharray="733 981" transform="rotate(159 298 265)"/>
        <path stroke="#ffbf18" strokeWidth="24" d="M205 318a107 107 0 0 1 39-146"/>
        <path stroke="#a3c9fa" strokeWidth="5" d="m159 207-88 0m44 17H38m170 106h-94m42 17H90"/>
        <path stroke="#fc6957" strokeWidth="7" d="m467 89 14-19m3 35 27-7m-22 29 18 5"/>
      </g>
      <path fill="#ffbc13" d="M107 45q3 24 26 26-23 4-26 27-4-23-27-27 23-3 27-26ZM478 403q3 15 17 17-15 3-17 18-2-15-18-18 16-2 18-17Z"/>
      <path fill="#2269eb" d="M155 407q3 14 16 16-13 2-16 16-2-14-16-16 14-2 16-16ZM555 196q2 11 13 13-11 2-13 12-2-10-13-12 11-2 13-13Z"/>
      <circle cx="185" cy="39" r="6" fill="#14c195"/><circle cx="55" cy="273" r="7" fill="#ff7064"/>
      <ellipse cx="302" cy="504" rx="207" ry="12" fill="#e5efff"/>
      {/* Far arm and stride */}
      <path fill="#bc5337" d="M319 145q16-3 29 20l40 45q15-11 45-42l2-17 13-7 20 11-5 19-15 9q-42 66-66 67-17 1-74-56Z"/>
      <path fill="#ec8557" d="m429 173 7-12-3-6 1-11 5-3 5 10 5-11 15 3 8 12-6 16-16 8-7 8Z"/>
      <path fill="#c65b3b" d="M290 275c43-9 91-20 106-8 15 13 11 50 11 73 10 26 9 63 22 101l-24 8c-14-32-36-64-37-93l-8-37c-33 18-65 21-101 19Z"/>
      <path fill="#f09761" d="M345 277q50-16 52 11l6 56 18 74-9 7-27-72-13-51-27 8Z"/>
      <path fill="#fff" d="m393 416 30-10 13 36-30 10Z"/>
      <path fill="#2569ec" d="m395 421 30-10 2 5-30 10Z"/>
      <path fill="#fb5142" d="m399 449 36-16c11 17 25 22 54 25q16 5 13 16l-97 6Z"/>
      <path fill="#fff" d="m405 471 97-4q6 14-21 15l-75 5Zm13-20 11 5 28-2-25 11Z"/>
      <path fill="#17294d" d="m406 482 77-4 20-5q-3 9-16 10l-80 6Z"/>
      <path fill="#142349" d="M287 267q21 3 50-2l13 68-86 17-25-56Z"/>
      {/* Near leg, running shoe */}
      <path fill="#ea8050" d="M235 301c-17 10-40 57-55 68-26-11-55-15-90-36l-12 20c34 32 86 64 113 65 22-2 75-66 88-77Z"/>
      <path fill="#ffac71" d="m222 330 19 9-56 49q-41-23-87-39l-4-10q53 23 85 30Z"/>
      <path fill="#c15a3c" d="M106 367q50 32 83 38l78-73 9 9q-70 85-88 77-23 0-82-38Z"/>
      <path fill="#fff" d="m122 347-15 34-36-25 16-29Z"/>
      <path stroke="#3270eb" strokeWidth="5" d="m115 346-15 31"/>
      <path fill="#ff5b47" d="M91 327 78 355q-27-2-44 33-12 16-23 7 4-21 23-45l30-42Z"/>
      <path fill="white" d="m65 311-26 42-19 40-10 5q-8-6 3-27l39-67Z"/>
      <path fill="#17294d" d="M54 306 15 372q-8 15-4 25-12-2 1-29l37-64Z"/>
      <path fill="#fff6e3" d="m69 329-14 12-12 25 22-22Z"/>
      {/* Torso */}
      <path fill="#f28d55" d="m286 188 60 28c-15 30-43 42-41 68l-70-11q40-37 51-85Z"/>
      <path fill="#c55a3b" d="m282 201 58 24-8 11-42-7-36 38-15-2Z"/>
      <path fill="url(#shorts)" d="M246 252q23 17 63 17c3 29-13 75-58 104l-49-44q5-36 44-77Z"/>
      <path fill="#34528b" d="M247 252q24 15 62 17l-3 12q-38-2-66-19Z"/>
      <path fill="none" stroke="#65a4ff" strokeWidth="4" d="M257 271q-22 13-37 72"/>
      <path fill="#142349" d="M312 67c-33-36-61-52-98-29-37 24-52 8-65-5 20 68 88 4 119 43-45-26-71 42-125 13 64 57 113-29 149 13Z"/>
      <path fill="#304775" d="M276 60c-42-39-72 9-100-2 38 16 60-15 100 2ZM187 104q47-27 70-19-38 3-70 19Z"/>
      <path fill="#ffbc16" d="m284 74 14-14 15 20-14 14Z"/>
      <path fill="#ed8250" d="M321 100q-4 30-25 46l19 20 18-3 18-35Z"/>
      <path fill="#c15b3b" d="m321 101 31 22-14 26-17-25Z"/>
      <path fill="#f5945d" d="M326 64q50-20 52 29l-2 8 5 14-9 1-5 18q-7 11-28-9l-15-12Z"/>
      <path fill="#132343" d="M357 76q-8 16-20 19l-3 17-11 11c-42-23-31-80 19-80 25 0 39 16 42 39Z"/>
      <path fill="#36528a" d="M312 68q21-29 54-12-23-5-54 12Z"/>
      <path fill="#ff6351" d="M300 91q41-23 84-24l3 11q-52 3-85 24Z"/>
      <circle cx="333" cy="102" r="9" fill="#f5945d"/>
      <path d="M333 105v9" stroke="#fff" strokeWidth="5" strokeLinecap="round"/><circle cx="334" cy="102" r="5" fill="#fff"/>
      <path d="M361 93q6-2 10 1m-9 7 8 1" stroke="#132343" strokeLinecap="round" strokeWidth="2.7"/>
      <path d="M370 122q-8 0-10-3" stroke="#8b362d" strokeWidth="2" strokeLinecap="round"/>
      <path fill="#1161e5" d="M300 130q15 12 38 14l6 20c9 10 28 24 18 42l-24 28-66-28q25-37 6-54Z"/>
      <path fill="#438aff" d="m324 155 13-9 6 20q31 24 15 44l-9 10-30-17Z"/>
      <path fill="#1342af" d="m275 196 68 29-6 11-69-28Z"/>
      {/* Near arm and watch */}
      <path fill="#f89159" d="M323 143c-13-11-32-10-46-4l-70 30c-15 6-16 16-23 29l-22 53-15 6-10 17 9 14 18-2 11-21c23-25 38-56 52-67l75-18q35-6 21-37Z"/>
      <path fill="#ffae73" d="M309 143q-11-9-35 1l-63 29q-17 5-34 56l30-43 75-26Z"/>
      <path fill="#ce633e" d="m175 264 26-47q15-25 28-29l67-16 26-10q-6 17-27 20l-68 16Z"/>
      <path fill="#122448" d="m163 244 24 11 6-11-25-11Z"/>
      <rect x="168" y="233" width="18" height="18" rx="6" fill="#203862" stroke="white" strokeWidth="2" transform="rotate(25 177 242)"/>
      <circle cx="177" cy="242" r="5" stroke="#1fdeb1" strokeWidth="2"/>
    </svg>
    <div className="float-card hero-steps"><i><Footprints size={24} /></i><div>{t.steps}<strong>{(12480).toLocaleString(locale)}</strong></div>
      <div className="spark">{[10,17,11,23,17,28,35].map((h,i) => <b key={i} style={{height:h}}/>)}</div>
    </div>
    <div className="float-card hero-min"><i><Flame size={25} fill="#ff705a" color="#ff705a"/></i><div>{t.active}<strong>48 min</strong></div></div>
  </div>;
}
