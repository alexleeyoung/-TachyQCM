import "server-only";

import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

// Cloudflare R2 through its S3 API, one client for two buckets:
// - the receipts bucket is PRIVATE: objects are only readable through short-lived
//   presigned URLs generated after an admin check;
// - the public bucket (`R2_PUBLIC_BUCKET`, served at `NEXT_PUBLIC_R2_PUBLIC_URL`) holds
//   faculty emblems (and later question images): never anything private.

const accountId = process.env.R2_ACCOUNT_ID;
const accessKeyId = process.env.R2_ACCESS_KEY_ID;
const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
const receiptsBucket = process.env.R2_RECEIPTS_BUCKET;
const publicBucket = process.env.R2_PUBLIC_BUCKET;

let client: S3Client | null = null;

const hasCredentials = () => Boolean(accountId && accessKeyId && secretAccessKey);

export function isReceiptStorageConfigured(): boolean {
  return hasCredentials() && Boolean(receiptsBucket);
}

/** Emblem uploads need the public bucket and its public URL (else nothing could show the image). */
export function isPublicStorageConfigured(): boolean {
  return hasCredentials() && Boolean(publicBucket && process.env.NEXT_PUBLIC_R2_PUBLIC_URL);
}

function s3(): S3Client {
  if (!hasCredentials()) throw new Error("R2 storage is not configured (R2_* env vars).");
  client ??= new S3Client({
    region: "auto", // required by the SDK, not used by R2
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: accessKeyId!, secretAccessKey: secretAccessKey! },
  });
  return client;
}

export async function putReceipt(key: string, body: Uint8Array, contentType: string): Promise<void> {
  if (!receiptsBucket) throw new Error("R2_RECEIPTS_BUCKET is not set.");
  await s3().send(new PutObjectCommand({ Bucket: receiptsBucket, Key: key, Body: body, ContentType: contentType }));
}

/** Read URL valid for 5 minutes. */
export async function receiptUrl(key: string): Promise<string> {
  return getSignedUrl(s3(), new GetObjectCommand({ Bucket: receiptsBucket, Key: key }), { expiresIn: 300 });
}

export async function deleteReceipt(key: string): Promise<void> {
  await s3().send(new DeleteObjectCommand({ Bucket: receiptsBucket, Key: key }));
}

/** Content-addressed keys never change content: browsers and the CDN may keep them for a year. */
export async function putPublicObject(key: string, body: Uint8Array, contentType: string): Promise<void> {
  if (!publicBucket) throw new Error("R2_PUBLIC_BUCKET is not set.");
  await s3().send(
    new PutObjectCommand({
      Bucket: publicBucket,
      Key: key,
      Body: body,
      ContentType: contentType,
      CacheControl: "public, max-age=31536000, immutable",
    }),
  );
}

export async function deletePublicObject(key: string): Promise<void> {
  if (!publicBucket) throw new Error("R2_PUBLIC_BUCKET is not set.");
  await s3().send(new DeleteObjectCommand({ Bucket: publicBucket, Key: key }));
}
