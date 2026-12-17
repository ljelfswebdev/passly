// The same drawing is used on the level cards and as five independent paint targets.
export default function Dinosaur({ part = "", colour = "", painted = {}, variant = 0 }) {
  const ink = "#122c50";
  const base = ["#58deaa", "#ffc95d", "#9a96ff"][variant];
  const accent = ["#139f8f", "#f28c45", "#7357d6"][variant];
  const fill = (key, normal = base) => (part === key ? colour || "white" : painted[key] || normal);
  return (
    <svg viewBox="0 0 340 245" aria-hidden="true" className="junior-dino">
      <ellipse fill="#163059" opacity=".13" cx="168" cy="222" rx="116" ry="10" />
      <g stroke={ink} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
        <path
          fill={accent}
          d="M152 45 Q178 2 188 59 Q225 30 210 82 Q248 72 236 114 Q277 108 262 148 L189 164Z"
        />
        <path fill={fill("tail")} d="M220 130 Q284 175 308 114 Q317 94 321 125 Q329 207 227 201Z" />
        <path
          fill={fill("body")}
          d="M92 96 Q67 197 138 208 Q254 235 259 173 Q259 127 203 100 L172 63Z"
        />
        <path
          fill="#fff0ba"
          stroke="none"
          d="M99 117 Q76 178 134 202 Q211 225 196 176 Q178 121 99 117Z"
        />
        <path
          fill={fill("feet", accent)}
          d="M138 187 Q112 189 108 206 Q103 225 125 225 H154 Q172 225 167 198 M215 180 Q190 182 184 207 Q183 225 201 225 H227 Q252 225 243 189"
        />
        <path
          fill="none"
          d="M123 222 L125 214 M138 222 L140 214 M201 222 L203 214 M216 222 L218 214"
        />
        <path
          fill={fill("head")}
          d="M190 90 Q203 17 130 17 Q77 15 68 63 Q18 62 21 98 Q22 136 91 137 Q173 146 190 90Z"
        />
        <path fill="white" d="M44 114 L55 129 L61 117 M70 117 L78 132 L88 116" strokeWidth="3" />
        <path d="M32 107 Q69 130 120 103" fill="none" />
        <path strokeWidth="7" d="M40 88 L41 88 M62 87 L63 87" />
        <ellipse fill="white" cx="134" cy="64" rx="18" ry="23" />
        <ellipse fill={ink} cx="130" cy="65" rx="9" ry="13" />
        <circle stroke="none" fill="white" cx="128" cy="59" r="4" />
        <ellipse fill="#ff967e" stroke="none" cx="152" cy="95" rx="14" ry="7" />
        <path fill={fill("body")} d="M154 140 Q137 163 151 171 Q164 182 183 150" />
        <g fill={fill("spots", accent)} strokeWidth="3">
          <circle cx="202" cy="123" r="11" />
          <circle cx="230" cy="145" r="10" />
          <circle cx="203" cy="151" r="7" />
        </g>
        {variant === 1 && (
          <path fill="#68d9ff" d="M70 46 Q85 -2 144 13 L152 30 L92 45 Q35 61 31 46Z" />
        )}
        {variant === 2 && (
          <g fill="#ffe36e">
            <path d="M87 39 L71 10 L103 22 L117 4 L131 22 L161 9 L151 35Z" />
            <path d="M188 137 Q215 74 280 77 L256 102 L279 109 L243 128 L258 140 L214 155Z" />
          </g>
        )}
      </g>
    </svg>
  );
}
