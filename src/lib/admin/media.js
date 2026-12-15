import { randomUUID } from "node:crypto";
import { RequestError } from "../request-error.js";
import { store } from "../db.js";

const maxSize = 3 * 1024 * 1024;
export function cloudReady(env = process.env) {
  return Boolean(
    env.POLITEST_DEMO !== "1" &&
    env.POLITEST_DISABLE_EXTERNAL !== "1" &&
    env.CLOUDINARY_CLOUD_NAME &&
    env.CLOUDINARY_API_KEY &&
    env.CLOUDINARY_API_SECRET,
  );
}
export function siteFolder(env = process.env) {
  const folder = env.CLOUDINARY_FOLDER || "cambridge";
  if (!/^(?:politest|cambridge)(?:[-_][a-z0-9_-]+)?(?:\/[a-z0-9_-]+)*$/.test(folder))
    throw new RequestError("Comprueba la carpeta de Passly.");
  return folder + "/portada";
}
export async function prepareImage(encoded) {
  if (
    typeof encoded !== "string" ||
    !encoded ||
    encoded.length > (maxSize * 4) / 3 ||
    !/^[a-z\d+/]+={0,2}$/i.test(encoded)
  )
    throw new RequestError("Selecciona un archivo de hasta 3 MB.");
  const { default: sharp } = await import("sharp");
  try {
    const image = sharp(Buffer.from(encoded, "base64"), {
      limitInputPixels: 24000000,
      failOn: "error",
    });
    const meta = await image.metadata();
    if (!["jpeg", "png", "webp"].includes(meta.format) || meta.pages > 1)
      throw new Error("Unsupported image");
    return await image
      .rotate()
      .resize({ width: 2560, height: 1600, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 88 })
      .toBuffer();
  } catch {
    throw new RequestError("Selecciona una imagen JPG, PNG o WebP válida de hasta 24 megapíxeles.");
  }
}
async function upload(buffer, opts) {
  const { v2 } = await import("cloudinary");
  return new Promise((resolve, reject) => {
    const stream = v2.uploader.upload_stream(opts, (error, result) =>
      error ? reject(error) : resolve(result),
    );
    stream.on("error", reject);
    stream.end(buffer);
  });
}
export async function uploadCover(encoded, actor, env = process.env, send = upload) {
  if (!cloudReady(env)) throw new RequestError("Cloudinary no está configurado.", 503);
  const data = await prepareImage(encoded);
  const folder = siteFolder(env),
    id = randomUUID();
  const options = {
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
    folder,
    public_id: id,
    overwrite: false,
    resource_type: "image",
    type: "upload",
    format: "webp",
    timeout: 20000,
    ...(env.CLOUDINARY_UPLOAD_PRESET ? { upload_preset: env.CLOUDINARY_UPLOAD_PRESET } : {}),
  };
  let result;
  try {
    result = await send(data, options);
  } catch {
    throw new RequestError(
      "Cloudinary no pudo guardar la imagen. Comprueba las credenciales y el preset.",
      502,
    );
  }
  const expected = folder + "/" + id;
  if (
    result?.public_id !== expected ||
    !Number.isSafeInteger(result.version) ||
    result.format !== "webp"
  )
    throw new RequestError("La imagen no se ha guardado en la carpeta prevista de Passly.", 502);
  const image = {
    id,
    url:
      "https://res.cloudinary.com/" +
      env.CLOUDINARY_CLOUD_NAME +
      "/image/upload/v" +
      result.version +
      "/" +
      expected +
      ".webp",
  };
  await store().save("media", {
    _id: id,
    kind: "cover",
    url: image.url,
    publicId: expected,
    actor,
    created: Date.now(),
  });
  return image;
}
export async function getCover(id) {
  if (id === null) return null;
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/.test(id))
    throw new RequestError("Selecciona una portada válida.");
  const image = await store().get("media", id);
  if (image?.kind !== "cover" || !image.publicId.startsWith(siteFolder() + "/"))
    throw new RequestError("No se encuentra esa imagen en Passly.");
  return { id, url: image.url };
}
