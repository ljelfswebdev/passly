import Image from "next/image";

const ink = "var(--color-night)";
const paper = "white";
const blue = "var(--color-brand)";
const orange = "var(--color-tertiary)";
const softBlue = "color-mix(in srgb, var(--color-brand) 30%, white)";
const softOrange = "color-mix(in srgb, var(--color-tertiary) 40%, white)";
const palettes = {
  planner: [blue, softBlue, orange],
  speech: [orange, softOrange, blue],
  notebook: [softBlue, blue, orange],
  reading: [ink, softBlue, orange],
  map: [softOrange, orange, blue],
  audio: [blue, softBlue, orange],
  cards: [softBlue, blue, orange],
  mail: [softOrange, orange, blue],
  timer: [ink, softBlue, orange],
};
function Star({ x, y, r = 1, fill = paper }) {
  return (
    <path
      transform={`translate(${x} ${y}) scale(${r})`}
      d="M0-19Q2-2 18 0Q2 2 0 19Q-2 2-18 0Q-2-2 0-19"
      fill={fill}
    />
  );
}
function Rules({ width = 146, count = 4 }) {
  return Array.from({ length: count }, (_, i) => (
    <path
      key={i}
      d={`M0 ${i * 19}h${i === count - 1 ? width * 0.62 : width}`}
      stroke={ink}
      strokeWidth="5"
      strokeLinecap="round"
      opacity=".63"
    />
  ));
}
function Pencil() {
  return (
    <g
      transform="translate(409 89) rotate(32)"
      stroke={ink}
      strokeLinejoin="round"
      strokeWidth={3.5}
    >
      <rect x="-13" y="0" width="26" height="180" rx="7" fill={softOrange} />
      <path d="M-13 23H13V180L0 211-13 180Z" fill={orange} />
      <path d="M-4 25V178" stroke={softOrange} strokeWidth="6" />
      <path d="M-13 180H13L0 211Z" fill={paper} />
      <path d="M-4 201H4L0 211Z" fill={ink} />
      <path d="M-13 18H13V28H-13Z" fill={paper} />
    </g>
  );
}
function Motif({ art, tint, accent }) {
  switch (art) {
    case "planner":
      return (
        <>
          <g transform="translate(158 69) rotate(-8 125 108)">
            <rect x="8" y="12" width="242" height="202" rx="15" fill={ink} />
            <rect width="242" height="202" rx="15" fill={paper} stroke={ink} strokeWidth={4} />
            <path
              d="M0 48V15Q0 0 15 0H227Q242 0 242 15V48Z"
              fill={accent}
              stroke={ink}
              strokeWidth={4}
            />
            {[35, 78, 121, 164, 207].map((x) => (
              <rect
                key={x}
                x={x - 5}
                y="-13"
                width="10"
                height="36"
                rx="5"
                fill={paper}
                stroke={ink}
                strokeWidth="4"
              />
            ))}
            {Array.from({ length: 15 }, (_, i) => (
              <rect
                key={i}
                x={19 + (i % 5) * 42}
                y={63 + Math.floor(i / 5) * 42}
                width="34"
                height="33"
                rx="6"
                fill={i === 8 ? accent : tint}
                opacity={i === 8 ? 1 : 0.48}
              />
            ))}
            {[0, 1, 2, 5, 6, 7, 8].map((i) => (
              <path
                key={i}
                d="M0 0l7 7 14-16"
                transform={`translate(${26 + (i % 5) * 42} ${81 + Math.floor(i / 5) * 42})`}
                stroke={ink}
                strokeWidth={4}
                fill="none"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}
          </g>
          <g transform="translate(44 -18)">
            <Pencil />
          </g>
        </>
      );
    case "notebook":
      return (
        <>
          <g transform="rotate(-9 261 175)">
            <rect x="167" y="60" width="200" height="237" rx="14" fill={ink} />
            <rect
              x="158"
              y="51"
              width="200"
              height="237"
              rx="14"
              fill={paper}
              stroke={ink}
              strokeWidth={4}
            />
            <path d="M196 53V286" stroke={orange} strokeWidth={2} />
            {Array.from({ length: 8 }, (_, i) => (
              <rect key={i} x={148} y={72 + i * 27} width="24" height="7" rx="4" fill={ink} />
            ))}
            <path d="M214 99H324" stroke={accent} strokeWidth="20" />
            <path d="M215 95h91" stroke={ink} strokeWidth="7" strokeLinecap="round" />
            <g transform="translate(214 135)">
              <Rules width={113} count={6} />
            </g>
          </g>
          <Pencil />
        </>
      );
    case "speech":
      return (
        <g stroke={ink} strokeWidth="4.5" strokeLinejoin="round">
          <g transform="rotate(7 349 211)">
            <path
              d="M268 124H420Q454 124 454 160V223Q454 253 421 253H409L419 291L364 253H268Q236 253 236 218V159Q236 124 268 124Z"
              fill={accent}
            />
            {[303, 345, 387].map((x) => (
              <circle key={x} cx={x} cy="200" r="9" fill={paper} stroke="none" />
            ))}
          </g>
          <g transform="rotate(-6 236 140)">
            <path
              d="M155 64H317Q349 64 349 101V161Q349 199 316 199H202L145 241L152 199Q119 196 119 164V100Q119 64 155 64Z"
              fill={paper}
            />
            <g transform="translate(163 115)">
              <Rules width={143} count={3} />
            </g>
          </g>
        </g>
      );
    case "reading":
      return (
        <g stroke={ink} strokeWidth="4" strokeLinejoin="round">
          <path
            d="M104 87Q208 61 279 94Q358 61 456 87V269Q350 246 279 280Q200 246 104 269Z"
            fill={accent}
          />
          <path
            d="M114 72Q205 46 280 87Q355 46 445 72V250Q352 228 280 266Q207 228 114 250Z"
            fill={paper}
          />
          <path d="M280 88V265" fill="none" />
          <g transform="translate(140 112) skewY(5)">
            <Rules width={112} count={6} />
          </g>
          <g transform="translate(310 124) skewY(-5)">
            <Rules width={106} count={6} />
          </g>
          <path d="M367 62L368 153L388 138L407 148V65Z" fill={accent} />
        </g>
      );
    case "timer":
      return (
        <g transform="rotate(12 280 177)" stroke={ink} strokeWidth="5">
          <rect x="264" y="30" width="32" height="40" rx="5" fill={paper} />
          <rect x="251" y="25" width="58" height="21" rx="6" fill={accent} />
          <path d="m351 98 23-29" strokeWidth="21" />
          <circle cx="280" cy="179" r="118" fill={accent} />
          <circle cx="280" cy="179" r="100" fill={paper} />
          <path d="M280 179V98A81 81 0 0 1 361 179Z" stroke="none" fill={tint} />
          {Array.from({ length: 12 }, (_, i) => (
            <path key={i} transform={`rotate(${i * 30} 280 179)`} d="M280 91v9" />
          ))}
          <path d="m223 148 57 31 43-55" fill="none" strokeWidth="9" strokeLinecap="round" />
          <circle cx="280" cy="179" r="10" fill={ink} />
        </g>
      );
    case "cards":
      return (
        <g stroke={ink} strokeWidth="4">
          <rect
            x="137"
            y="73"
            width="228"
            height="151"
            rx="11"
            fill={tint}
            transform="rotate(-16 251 148)"
          />
          <rect
            x="179"
            y="89"
            width="228"
            height="151"
            rx="11"
            fill={accent}
            transform="rotate(-3 293 165)"
          />
          <g transform="rotate(10 310 190)">
            <rect x="200" y="112" width="228" height="151" rx="11" fill={paper} />
            <circle cx="225" cy="135" r="6" fill={tint} />
            <text
              x="314"
              y="214"
              fill={ink}
              stroke="none"
              textAnchor="middle"
              fontSize={76}
              fontWeight="800"
              fontFamily="Georgia, serif"
            >
              Aa
            </text>
          </g>
        </g>
      );
    case "audio":
      return (
        <g stroke={ink} strokeWidth="5">
          <path d="M168 213V162a112 112 0 1 1 224 0V213" fill="none" strokeWidth="29" />
          <path
            d="M168 213V162a112 112 0 1 1 224 0V213"
            fill="none"
            stroke={paper}
            strokeWidth="19"
          />
          {[1, -1].map((i) => (
            <g key={i} transform={`translate(280 0) scale(${i} 1)`}>
              <rect x="86" y="166" width="59" height="95" rx="29" fill={accent} />
              <rect x="66" y="151" width="40" height="125" rx="18" fill={paper} />
            </g>
          ))}
          {[22, 54, 99, 44, 74, 26].map((h, i) => (
            <path
              key={i}
              d={`M${238 + i * 17} ${186 - h / 2}v${h}`}
              stroke={accent}
              strokeLinecap="round"
              strokeWidth={9}
            />
          ))}
        </g>
      );
    case "mail":
      return (
        <g transform="rotate(-7 280 175)" stroke={ink} strokeWidth="4" strokeLinejoin="round">
          <path d="M143 134L280 38L417 134V280H143Z" fill={tint} />
          <rect x="181" y="72" width="198" height="163" rx="9" fill={paper} />
          <g transform="translate(205 111)">
            <Rules width={143} count={4} />
          </g>
          <path d="M143 134L280 217L417 134V280H143Z" fill={accent} />
          <path d="M143 280L280 197L417 280Z" fill={softOrange} />
        </g>
      );
    default:
      return (
        <g stroke={ink} strokeWidth="4" strokeLinejoin="round">
          <path d="M119 103L224 69L333 104L441 70L455 244L340 279L224 246L105 284Z" fill={paper} />
          <path d="M224 69L333 104L340 279L224 246Z" fill={tint} opacity=".65" />
          <path
            d="M146 239Q164 149 228 197T367 179"
            strokeWidth={6}
            strokeDasharray="10 9"
            fill="none"
          />
          <path
            d="M345 188C304 144 289 121 289 99A56 56 0 0 1 401 99C401 121 387 146 345 188Z"
            fill={accent}
          />
          <circle cx="345" cy="99" r="20" fill={paper} />
        </g>
      );
  }
}
export default function Cover({ post, lead = false }) {
  if (post.cover?.url)
    return (
      <Image
        src={post.cover.url}
        width={1120}
        height={672}
        alt=""
        sizes={lead ? "(max-width:768px) 100vw, 650px" : "(max-width:768px) 100vw, 420px"}
        loading={lead ? "eager" : "lazy"}
        className="h-full w-full object-cover"
      />
    );
  const [bg, tint, accent] = palettes[post.art] || palettes.planner;
  return (
    <svg
      className="h-full w-full"
      aria-hidden="true"
      viewBox="0 0 560 336"
      preserveAspectRatio="xMidYMid slice"
    >
      <rect width="560" height="336" fill={bg} />
      <circle cx="278" cy="167" r="146" fill={tint} opacity=".22" />
      <path
        d="M-26 239Q-8 155 22 176T63 163T102 149M457 202Q500 167 502 196T540 212T589 189"
        fill="none"
        stroke={tint}
        strokeWidth="6"
        strokeLinecap="round"
      />
      <Star x={100} y={76} r={1.16} />
      <Star x={452} y={55} r={0.75} fill={accent} />
      <Star x={457} y={269} r={0.95} />
      <circle cx="125" cy="273" r="6" fill={accent} />
      <circle cx="485" cy="92" r="7" fill={paper} opacity=".7" />
      <Motif art={post.art} tint={tint} accent={accent} />
    </svg>
  );
}
