const ink = "#141C36";
const red = "#FF573B";
const gold = "#FFDA48";
const white = "#FFFDF6";

function stars() {
  return (
    <g fill={gold} stroke={ink} strokeWidth="5" strokeLinejoin="round">
      <path d="M53 100 Q61 148 97 149 Q64 159 58 197 Q49 156 16 154 Q48 147 53 100Z" />
      <path d="M396 30 Q405 72 435 75 Q405 81 401 114 Q394 80 361 76 Q393 68 396 30Z" />
      <path d="M92 312 Q98 344 122 347 Q98 351 94 381 Q89 352 65 350 Q88 344 92 312Z" />
    </g>
  );
}

function robot(accent) {
  return (
    <g stroke={ink} strokeWidth="9" strokeLinejoin="round" strokeLinecap="round">
      <path d="M213 85 L190 32" />
      <circle cx="190" cy="29" r="21" fill={red} />
      <path d="M156 255 Q81 255 62 298 M300 249 Q374 255 382 175" fill="none" strokeWidth="35" />
      <path
        d="M156 255 Q81 255 62 298 M300 249 Q374 255 382 175"
        fill="none"
        stroke={white}
        strokeWidth="15"
        strokeDasharray="6 8"
      />
      <path
        d="M343 156 Q328 128 361 119 L373 143 L392 143 L407 119 Q444 154 402 180 Q363 193 343 156Z"
        fill={red}
      />
      <circle cx="57" cy="304" r="23" fill={red} />
      <path d="M174 301 L158 368 M262 301 L278 368" strokeWidth="38" />
      <path
        d="M174 301 L158 368 M262 301 L278 368"
        stroke={white}
        strokeWidth="18"
        strokeDasharray="6 8"
      />
      <path
        d="M121 387 Q125 342 181 361 L181 387Z M254 387 L254 361 Q307 342 317 387Z"
        fill={accent}
      />
      <rect x="139" y="205" width="161" height="117" rx="33" fill={white} />
      <rect x="172" y="246" width="94" height="40" rx="10" fill={gold} />
      <path d="M198 262 V270 M218 262 V270 M238 262 V270" strokeWidth="6" />
      <g transform="rotate(-7 217 145)">
        <rect x="73" y="119" width="293" height="53" rx="19" fill={red} />
        <rect x="93" y="65" width="251" height="166" rx="54" fill={white} />
        <rect x="116" y="90" width="205" height="112" rx="44" fill={ink} />
        <g fill={accent} stroke="none">
          <rect x="155" y="113" width="24" height="42" rx="12" />
          <rect x="258" y="113" width="24" height="42" rx="12" />
        </g>
        <path d="M199 161 Q217 185 238 161" fill="none" stroke={white} strokeWidth="8" />
        <path d="M148 166 h17 M270 166 h17" stroke="#FF936F" />
      </g>
    </g>
  );
}

function moon() {
  return (
    <g stroke={ink} strokeWidth="9" strokeLinecap="round" strokeLinejoin="round">
      <path
        d="M272 36 C39 9 28 359 243 368 Q355 369 399 248 C238 299 166 113 272 36Z"
        fill={gold}
      />
      <path d="M124 190 q20 30 43 0 M163 240 Q184 270 209 239" fill="none" />
      <path d="M136 217 h20" strokeWidth="16" stroke="#FF8862" />
      <path
        d="M302 93 l16 42 44 5 -34 28 10 42 -36 -24 -37 24 10 -42 -34 -28 44 -5Z"
        fill={white}
      />
      <path d="M18 308 Q22 282 54 282 Q82 216 122 280 Q170 270 173 308Z" fill={white} />
    </g>
  );
}

function rocket(accent) {
  return (
    <g transform="rotate(34 220 205)" stroke={ink} strokeWidth="9" strokeLinejoin="round">
      <path d="M164 164 Q71 209 96 320 L178 271 M276 164 Q369 209 344 320 L262 271" fill={red} />
      <path d="M181 286 Q157 328 220 405 Q283 328 259 286Z" fill={gold} />
      <path d="M220 14 Q109 95 163 283 H277 Q331 95 220 14Z" fill={white} />
      <path d="M220 14 Q183 42 162 96 H278 Q257 42 220 14Z" fill={red} />
      <path d="M158 251 H282 L277 285 H163Z" fill={red} />
      <circle cx="220" cy="174" r="47" fill={accent} />
      <path d="M196 177 Q199 154 220 150" stroke={white} fill="none" strokeLinecap="round" />
    </g>
  );
}

function timer(accent) {
  return (
    <g
      transform="rotate(12 220 214)"
      stroke={ink}
      strokeWidth="11"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <path d="M221 104 V48 M308 133 L350 89" strokeWidth="29" />
      <rect x="179" y="23" width="84" height="44" rx="12" fill={red} />
      <circle cx="222" cy="228" r="148" fill={accent} />
      <circle cx="222" cy="220" r="122" fill={white} />
      <path d="M222 112 A108 108 0 0 1 330 220 L222 220Z" fill={red} stroke="none" />
      <path d="M222 116 V134 M222 305 V324 M116 220 H134 M308 220 H325 M222 220 L282 168" />
      <circle cx="222" cy="220" r="13" fill={ink} />
      <path d="M45 218 H6 M69 265 H31 M89 311 H68" />
    </g>
  );
}

function pencil() {
  return (
    <g stroke={ink} strokeWidth="10" strokeLinejoin="round" strokeLinecap="round">
      <path d="M62 371 Q186 308 236 352 T413 337" fill="none" stroke={red} strokeWidth="17" />
      <g transform="rotate(44 234 188)">
        <rect x="180" y="8" width="109" height="255" rx="27" fill="#FF908B" />
        <path d="M180 69 H289 V267 L234 368 L180 267Z" fill="#FFDEB3" />
        <path d="M180 75 H289 V267 L254 251 L217 267 L180 250Z" fill={gold} />
        <path d="M218 259 V86 M255 248 V86" strokeWidth="6" />
        <rect x="175" y="54" width="119" height="42" rx="8" fill={white} />
        <path d="M217 333 H251 L234 368Z" fill={ink} />
      </g>
    </g>
  );
}

export function Sticker({ design, accent, size }) {
  const draw = { robot, moon, rocket, quiz: timer, fix: pencil }[design];
  return (
    <svg width={size} height={size} viewBox="0 0 450 420">
      {stars()}
      {draw(accent)}
    </svg>
  );
}
