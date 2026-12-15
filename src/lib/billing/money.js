export function euros(cents) {
  return (cents / 100).toFixed(2).replace(".", ",") + " €";
}

export function parseEuros(text) {
  const match = /^(\d{1,4})(?:[.,](\d{1,2}))?$/.exec(text.trim());
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] || "").padEnd(2, "0"));
}
