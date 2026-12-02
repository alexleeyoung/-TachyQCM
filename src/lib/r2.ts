import "server-only";

import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

// Cloudflare R2 through its S3 API. The receipts bucket is PRIVATE: objects are only
// readable through short-lived presigned URLs generated after an admin check.

const accountId = process.env.R2_ACCOUNT_ID;
const accessKeyId = process.env.R2_ACCESS_KEY_ID;
const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
const receiptsBucket = process.env.R2_RECEIPTS_BUCKET;

let client: S3Client | null = null;

export function isReceiptStorageConfigured(): boolean {
  return Boolean(accountId && accessKeyId && secretAccessKey && receiptsBucket);
}

function s3(): S3Client {
  if (!isReceiptStorageConfigured()) throw new Error("R2 receipts storage is not configured (R2_* env vars).");
  client ??= new S3Client({
    region: "auto", // required by the SDK, not used by R2
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: accessKeyId!, secretAccessKey: secretAccessKey! },
  });
  return client;
}

export async function putReceipt(key: string, body: Uint8Array, contentType: string): Promise<void> {
  await s3().send(new PutObjectCommand({ Bucket: receiptsBucket, Key: key, Body: body, ContentType: contentType }));
}

/** Read URL valid for 5 minutes. */
export async function receiptUrl(key: string): Promise<string> {
  return getSignedUrl(s3(), new GetObjectCommand({ Bucket: receiptsBucket, Key: key }), { expiresIn: 300 });
}

export async function deleteReceipt(key: string): Promise<void> {
  await s3().send(new DeleteObjectCommand({ Bucket: receiptsBucket, Key: key }));
}
