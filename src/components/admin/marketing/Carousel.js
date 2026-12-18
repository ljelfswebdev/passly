import { Sticker } from "./Illustrations";
import { examColors } from "@/lib/marketing/palette";

const ink = "#141C36";
const paper = "#FFFDF6";
const red = "#FF5639";

const row = { display: "flex", alignItems: "center" };
const spread = { ...row, justifyContent: "space-between" };
const stack = { display: "flex", flexDirection: "column" };
const centered = { ...stack, flexGrow: 1, justifyContent: "center" };
const label = { fontSize: 31, letterSpacing: 4, textTransform: "uppercase" };

// Keep the text in fixed areas so a longer example never moves the footer.
function Copy({ children, size, height, width = 928, weight = 900, align = "left" }) {
  const text = String(children);
  let fontSize = size;
  while (fontSize > 26) {
    const capacity = width / fontSize;
    let lines = 1;
    let used = 0;
    for (const word of text.split(" ")) {
      const length = Array.from(word).reduce((sum, letter) => {
        if (/[iltrjI.,'’!]/.test(letter)) return sum + 0.36;
        if (/[mwWMQO]/.test(letter)) return sum + 0.94;
        return sum + (/[A-Z]/.test(letter) ? 0.77 : 0.6);
      }, 0);
      if (used && used + length > capacity) {
        lines++;
        used = 0;
      }
      lines += Math.floor(length / capacity);
      used += (length % capacity) + 0.28;
    }
    if (lines * fontSize * 1.16 <= height) break;
    fontSize -= 2;
  }
  return (
    <div
      style={{
        display: "flex",
        width,
        height,
        alignItems: "center",
        justifyContent: align === "center" ? "center" : "flex-start",
      }}
    >
      <div
        style={{
          fontSize,
          fontWeight: weight,
          letterSpacing: weight === 900 ? -0.04 * fontSize : -0.015 * fontSize,
          lineHeight: 1.1,
          wordBreak: "break-word",
          textAlign: align,
        }}
      >
        {text}
      </div>
    </div>
  );
}

function Header({ focus, dark }) {
  return (
    <div style={spread}>
      <div style={{ ...row, fontSize: 57, letterSpacing: -3 }}>
        <svg width="70" height="70" viewBox="0 -3 44 44">
          <path fill={dark ? "#FF8352" : red} d="M2 7Q11 7 20 15V37Q12 31 2 31Z" />
          <path fill={dark ? paper : "#2755C6"} d="M23 15Q30 8 42 7V31Q32 31 23 37Z" />
          <path fill={dark ? "#FF8352" : red} d="M12 1Q19 2 24 8L21 12Q17 8 12 6Z" />
        </svg>
        <span style={{ marginLeft: 13 }}>Passly</span>
      </div>
      <div
        style={{
          ...row,
          padding: "11px 26px",
          border: "3px solid " + (dark ? paper : ink),
          borderRadius: 60,
          fontSize: 34,
        }}
      >
        {focus}
      </div>
    </div>
  );
}

function Footer({ reveal, accent }) {
  return (
    <div style={{ ...spread, height: 82 }}>
      <div style={{ ...row, fontSize: 36, letterSpacing: -1 }}>
        {reveal ? "Practica gratis en Passly" : "Desliza para ver la solución"}
        {!reveal && (
          <svg width="95" height="50" viewBox="0 0 95 50">
            <path
              d="M21 25H85M66 6L85 25L66 44"
              fill="none"
              stroke={accent}
              strokeWidth="7"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </div>
      <div style={{ ...row, gap: 10 }}>
        {[false, true].map((active) => (
          <div
            key={String(active)}
            style={{
              width: active === reveal ? 64 : 20,
              height: 20,
              borderRadius: 30,
              backgroundColor: accent,
              opacity: active === reveal ? 1 : 0.35,
            }}
          />
        ))}
      </div>
    </div>
  );
}

function Quiz({ draft, accent }) {
  return (
    <div style={centered}>
      <div style={spread}>
        <div style={stack}>
          <div style={{ ...label, color: accent, marginTop: 18 }}>Reto de 10 segundos</div>
          <Copy width={635} size={92} height={258}>
            {draft.title}
          </Copy>
        </div>
        <Sticker design="quiz" size={290} accent={accent} />
      </div>
      <div
        style={{
          ...row,
          padding: "12px 38px",
          margin: "32px 0 38px",
          backgroundColor: accent,
          color: ink,
          borderRadius: 36,
          transform: "rotate(-2deg)",
          boxShadow: "0px 12px 0px " + ink,
        }}
      >
        <Copy width={844} size={74} height={244}>
          {draft.card}
        </Copy>
      </div>
      {draft.options.map((option, i) => (
        <div
          key={option}
          style={{
            ...row,
            backgroundColor: paper,
            color: ink,
            borderRadius: 68,
            padding: "9px 25px",
            marginTop: 18,
          }}
        >
          <div
            style={{
              ...row,
              width: 76,
              height: 76,
              borderRadius: 44,
              justifyContent: "center",
              backgroundColor: ink,
              color: accent,
              fontSize: 42,
              marginRight: 30,
            }}
          >
            {"ABC"[i]}
          </div>
          <Copy size={52} width={750} height={98}>
            {option}
          </Copy>
        </div>
      ))}
    </div>
  );
}

function Picture({ draft, accent, base }) {
  return (
    <div style={{ ...centered, alignItems: "center" }}>
      <div style={{ ...label, color: base, marginTop: 18 }}>Adivinanza visual</div>
      <Copy align="center" size={88} height={214}>
        {draft.title}
      </Copy>
      <div
        style={{
          ...row,
          width: 660,
          height: 444,
          borderRadius: 250,
          backgroundColor: accent,
          justifyContent: "center",
          margin: "16px 0 54px",
        }}
      >
        <Sticker design={draft.design} accent={accent} size={478} />
      </div>
      <div
        style={{
          ...stack,
          alignItems: "center",
          backgroundColor: base,
          borderRadius: 48,
          color: paper,
          padding: "12px 38px",
          boxShadow: "0px 12px 0px " + ink,
        }}
      >
        <div
          style={{
            position: "absolute",
            top: -26,
            width: 60,
            height: 60,
            backgroundColor: base,
            transform: "rotate(45deg)",
          }}
        />
        <Copy align="center" width={844} height={244} size={66}>
          {draft.card}
        </Copy>
      </div>
    </div>
  );
}

function Correction({ draft, base, accent }) {
  return (
    <div style={centered}>
      <div
        style={{
          ...row,
          alignSelf: "flex-start",
          ...label,
          color: paper,
          backgroundColor: base,
          borderRadius: 8,
          padding: "13px 24px",
          transform: "rotate(-3deg)",
        }}
      >
        Caza el error
      </div>
      <Copy size={108} height={300}>
        {draft.title}
      </Copy>
      <div
        style={{
          ...stack,
          position: "relative",
          backgroundColor: paper,
          border: "5px solid " + ink,
          borderRadius: 22,
          padding: "36px 40px 56px",
          boxShadow: "13px 16px 0px " + ink,
          transform: "rotate(-3deg)",
          marginTop: 40,
          marginBottom: 80,
        }}
      >
        <div style={{ ...spread, marginBottom: 30 }}>
          {Array.from({ length: 13 }, (_, i) => (
            <div
              key={i}
              style={{ width: 24, height: 24, borderRadius: 16, backgroundColor: ink }}
            />
          ))}
        </div>
        <div
          style={{
            position: "absolute",
            top: 95,
            left: 0,
            width: 918,
            height: 2,
            backgroundColor: "#FF9987",
          }}
        />
        <Copy width={830} size={88} height={336}>
          {draft.card}
        </Copy>
        <svg width="395" height="48" viewBox="0 0 395 48">
          <path
            d="M10 28 Q158 4 376 13 Q183 16 56 40"
            fill="none"
            stroke={red}
            strokeWidth="11"
            strokeLinecap="round"
          />
        </svg>
        <div style={{ display: "flex", position: "absolute", right: -30, bottom: -122 }}>
          <Sticker design="fix" accent={accent} size={255} />
        </div>
      </div>
    </div>
  );
}

function Solution({ draft, base, accent }) {
  const index = draft.options?.indexOf(draft.answer);
  return (
    <div style={centered}>
      <div style={spread}>
        <div style={{ ...stack, gap: 16 }}>
          <div style={{ ...label, color: accent }}>Solución</div>
          <div style={{ fontSize: 82, letterSpacing: -4 }}>
            {draft.options
              ? "Opción " + "ABC"[index]
              : draft.design === "fix"
                ? "Así se dice"
                : "La respuesta"}
          </div>
        </div>
        <Sticker design={draft.design} accent={accent} size={242} />
      </div>
      <div
        style={{
          ...stack,
          marginTop: 24,
          borderRadius: 38,
          backgroundColor: paper,
          color: ink,
          boxShadow: "0px 14px 0px " + ink,
        }}
      >
        <div
          style={{
            ...row,
            padding: "15px 46px",
            backgroundColor: accent,
            borderRadius: "38px 38px 0 0",
          }}
        >
          <Copy width={832} size={100} height={268}>
            {draft.answer}
          </Copy>
        </div>
        <div style={{ ...stack, padding: "44px 46px 34px" }}>
          <div style={{ ...label, color: base }}>¿Por qué?</div>
          <Copy width={832} size={54} height={316} weight={500}>
            {draft.explanation}
          </Copy>
        </div>
      </div>
    </div>
  );
}

export default function Carousel({ draft, reveal }) {
  const [base, accent] = examColors(draft.focus);
  const dark = reveal || draft.design === "quiz";
  const Cover = draft.design === "quiz" ? Quiz : draft.design === "fix" ? Correction : Picture;
  const Page = reveal ? Solution : Cover;
  return (
    <div
      style={{
        ...stack,
        width: "100%",
        height: "100%",
        backgroundColor: dark ? base : draft.design === "fix" ? accent : paper,
        padding: "62px 76px",
        fontFamily: "DM Sans",
        fontWeight: 900,
        color: dark ? paper : ink,
      }}
    >
      <Header focus={draft.focus || "English"} dark={dark} />
      <Page draft={draft} accent={accent} base={base} />
      <Footer reveal={reveal} accent={dark ? accent : ink} />
    </div>
  );
}
