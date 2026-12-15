export async function request(path, body = {}, method = "POST") {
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
  const data = await r.json().catch(() => ({ error: "No se pudo conectar con el servidor." }));
  if (!r.ok || data.error) {
    const e = new Error(data.error);
    e.status = r.status;
    throw e;
  }
  return data;
}
