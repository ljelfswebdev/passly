import { productionDeployment } from "./deployment.js";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import bcrypt from "bcryptjs";
import { RequestError } from "./request-error.js";

const derive = promisify(scrypt);
const format = "scrypt-v1";
const options = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };

// Only a five-character hash prefix leaves the server. Padding hides the real
// number of matches. SHA-1 is the range API's lookup format, never our storage.
export async function compromised(password, send = fetch) {
  const digest = createHash("sha1").update(password).digest("hex").toUpperCase();
  const response = await send("https://api.pwnedpasswords.com/range/" + digest.slice(0, 5), {
    headers: { "Add-Padding": "true" },
    signal: AbortSignal.timeout(3500),
    redirect: "error",
    cache: "no-store",
  });
  if (!response.ok) throw Error("Password check unavailable");
  const lines = (await response.text()).trim().split(/\r?\n/);
  if (!lines.every((line) => /^[A-F0-9]{35}:\d+$/i.test(line)))
    throw Error("Invalid password check response");
  return lines.some((line) => {
    const [suffix, count] = line.split(":");
    return suffix.toUpperCase() === digest.slice(5) && Number(count) > 0;
  });
}

export async function hashPassword(password) {
  if (typeof password !== "string" || [...password].length < 15 || [...password].length > 128)
    throw new RequestError("Escribe una contraseña de 15 a 128 caracteres.");
  const simple = password.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (
    new Set(password).size < 5 ||
    /^(password|contrasea|passly|qwerty|1234567890|abcdefghij|letmein|iloveyou)\d*$/.test(simple) ||
    (productionDeployment() &&
      process.env.POLITEST_DISABLE_EXTERNAL !== "1" &&
      (await compromised(password).catch(() => {
        console.warn("Passly · password_screen_unavailable");
        throw new RequestError(
          "No se ha podido verificar la contraseña. Inténtalo más tarde.",
          503,
        );
      })))
  )
    throw new RequestError("Elige una contraseña menos común que no hayas usado antes.");
  const salt = randomBytes(16);
  const key = await derive(password, salt, 64, options);
  return [format, salt.toString("hex"), key.toString("hex")].join("$");
}

export async function matchesPassword(password, record) {
  if (typeof password !== "string" || password.length > 256) return false;
  if (record?.startsWith("$2")) {
    return Buffer.byteLength(password) <= 72 && bcrypt.compare(password, record);
  }
  const [version, salt, hash] = (record || "").split("$");
  const valid = version === format && /^[a-f0-9]{32}$/.test(salt) && /^[a-f0-9]{128}$/.test(hash);
  // Do comparable work for a missing account.
  const key = await derive(
    password,
    valid ? Buffer.from(salt, "hex") : randomBytes(16),
    64,
    options,
  );
  return valid && timingSafeEqual(key, Buffer.from(hash, "hex"));
}
