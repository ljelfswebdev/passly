// The portable file contains only public prompts and randomised choices.
// It runs without a server or credentials. Grading happens back in the account.
const escape = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

function optionMarkup(option, index) {
  return `
    <label>
      <input type="radio" required name="q${index}" value="${escape(option.id)}">
      <span>${escape(option.text)}</span>
    </label>
  `;
}

function promptMarkup(q, index) {
  return `
    <fieldset lang="en">
      <legend>${index + 1}. ${escape(q.prompt)}</legend>
      ${q.options.map((item) => optionMarkup(item, index)).join("")}
    </fieldset>
  `;
}

export function worksheet(attempt, copy) {
  return `<!doctype html>
<html lang="es">
  <head>
    <meta charset="utf-8">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; form-action 'none'; base-uri 'none'">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Passly · ${escape(attempt.title)}</title>
    <style>
      body {
        color: #182235;
        background: #f5f7fb;
        font: 1rem/1.5 system-ui, sans-serif;
        margin: 2rem auto;
        max-width: 38rem;
        padding: 0 1rem;
      }
      b {
        color: #28489a;
      }
      fieldset {
        background: white;
        border: 1px solid #bcc9df;
        border-radius: 1rem;
        padding: 1rem;
        margin: 1.5rem 0;
        min-width: 0;
        break-inside: avoid;
      }
      legend {
        font-weight: 700;
        overflow-wrap: anywhere;
      }
      label {
        display: flex;
        align-items: center;
        gap: .6rem;
        min-height: 3rem;
        cursor: pointer;
      }
      button {
        padding: 1rem;
        background: #28489a;
        color: white;
        border: 0;
        border-radius: .75rem;
        font: inherit;
        cursor: pointer;
      }
    </style>
  </head>
  <body>
    <main>
      <b>Passly · ${escape(copy.offline)}</b>
      <h1>${escape(attempt.title)}</h1>
      <p>${escape(copy.offlineSteps)}</p>
      <form data-id="${escape(attempt.id)}" data-version="${escape(attempt.v)}">
        ${attempt.questions.map(promptMarkup).join("")}
        <button type="submit">${escape(copy.saveAnswers)}</button>
      </form>
    </main>
    <script>
      const form = document.querySelector("form");
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        const payload = {
          id: form.dataset.id,
          version: Number(form.dataset.version),
          answers: Array.from(new FormData(form).values()),
        };
        const file = new Blob([JSON.stringify(payload)], {type: "application/json"});
        const link = document.createElement("a");
        link.href = URL.createObjectURL(file);
        link.download = "Passly-" + payload.id.slice(0,8) + ".json";
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 10000);
      });
    </script>
  </body>
</html>`;
}
