export async function request(path, body = {}, method = "POST", retry = true) {
  let r;
  try {
    r = await fetch("/api/" + path, {
      method,
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("Sin conexión. Vuelve a intentarlo.");
  }
  if (r.status === 428 && retry && path.startsWith("admin/")) {
    const confirmed = await new Promise((resolve) => {
      const event = new CustomEvent("passly:confirm", { cancelable: true, detail: resolve });
      if (window.dispatchEvent(event)) resolve(false);
    });
    if (confirmed) return request(path, body, method, false);
  }
  const data = await r.json().catch(() => ({ error: "No se pudo conectar con el servidor." }));
  if (!r.ok || data.error) {
    const e = new Error(data.error);
    e.status = r.status;
    throw e;
  }
  return data;
}

export function clearPrivateState() {
  try {
    for (const key of Object.keys(sessionStorage)) {
      if (
        key === "politest:study-timer" ||
        ["passly:programme:", "passly:memory:", "politest:draft:"].some((prefix) =>
          key.startsWith(prefix),
        )
      )
        sessionStorage.removeItem(key);
    }
  } catch {
    // The browser may disable storage on shared devices.
  }
}
