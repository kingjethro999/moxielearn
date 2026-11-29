import "server-only";
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { v2 as cloudinary } from "cloudinary";

const endpoint = process.env.AWS_ENDPOINT_URL_S3,
  accessKeyId = process.env.AWS_ACCESS_KEY_ID,
  secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY;
const bucket = process.env.MOXIE_STORAGE_BUCKET || "uploads";
const s3 =
  endpoint && accessKeyId && secretAccessKey
    ? new S3Client({
        endpoint,
        region: process.env.AWS_REGION ?? "us-east-2",
        credentials: { accessKeyId, secretAccessKey },
        forcePathStyle: true,
        maxAttempts: 2,
      })
    : null;
const cloud = Boolean(
  process.env.CLOUDINARY_CLOUD_NAME &&
  process.env.CLOUDINARY_API_KEY &&
  process.env.CLOUDINARY_SECRET,
);
if (cloud)
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_SECRET,
    secure: true,
  });
export function storageEnabled() {
  return Boolean(s3 || cloud);
}
export async function putObject(
  key: string,
  body: Buffer,
  mime: string,
): Promise<string> {
  if (s3) {
    try {
      await s3.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: body,
          ContentType: mime,
        }),
      );
      return key;
    } catch {
      if (!cloud || !mime.startsWith("image/"))
        throw Error("File storage is unavailable.");
    }
  }
  if (cloud && mime.startsWith("image/")) {
    const asset = await new Promise<string>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          public_id: key,
          type: "authenticated",
          resource_type: "image",
          overwrite: false,
        },
        (err, r) =>
          err || !r
            ? reject(Error("Image storage is unavailable."))
            : resolve(r.format + ":" + r.public_id),
      );
      stream.end(body);
    });
    return "cloudinary:" + asset;
  }
  throw Error("File storage is unavailable.");
}
function cloudAsset(key: string) {
  const value = key.slice("cloudinary:".length),
    separator = value.indexOf(":");
  return separator < 0
    ? { id: value, format: value.split(".").at(-1) || "png" }
    : { id: value.slice(separator + 1), format: value.slice(0, separator) };
}
export async function presignGet(key: string, expiresIn = 120) {
  if (key.startsWith("cloudinary:")) {
    const asset = cloudAsset(key);
    return cloudinary.utils.private_download_url(asset.id, asset.format, {
      resource_type: "image",
      type: "authenticated",
      expires_at: Math.floor(Date.now() / 1000) + expiresIn,
    });
  }
  if (!s3) throw Error("Storage unavailable.");
  return getSignedUrl(s3, new GetObjectCommand({ Bucket: bucket, Key: key }), {
    expiresIn,
  });
}
export async function readObject(key: string) {
  if (key.startsWith("cloudinary:")) {
    const r = await fetch(await presignGet(key), {
      signal: AbortSignal.timeout(15000),
    });
    if (!r.ok) throw Error("Image unavailable.");
    return Buffer.from(await r.arrayBuffer());
  }
  if (!s3) throw Error("Storage unavailable.");
  const result = await s3.send(
    new GetObjectCommand({ Bucket: bucket, Key: key }),
  );
  if (!result.Body) throw Error("Empty object.");
  return Buffer.from(await result.Body.transformToByteArray());
}
export async function removeObject(key: string) {
  if (key.startsWith("cloudinary:")) {
    await cloudinary.uploader.destroy(cloudAsset(key).id, {
      type: "authenticated",
      resource_type: "image",
      invalidate: true,
    });
  } else if (s3) {
    await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
  } else throw Error("Storage unavailable.");
}
