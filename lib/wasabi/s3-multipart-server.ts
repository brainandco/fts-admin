import type { S3Client } from "@aws-sdk/client-s3";
import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  HeadObjectCommand,
  ListPartsCommand,
  UploadPartCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const PRESIGN_PART_EXPIRES_SEC = 12 * 3600;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function s3CreateMultipartUpload(
  s3: S3Client,
  bucket: string,
  key: string,
  contentType: string
): Promise<string> {
  const out = await s3.send(
    new CreateMultipartUploadCommand({
      Bucket: bucket,
      Key: key,
      ContentType: contentType,
    })
  );
  const uploadId = out.UploadId;
  if (!uploadId) throw new Error("CreateMultipartUpload: missing UploadId");
  return uploadId;
}

export async function s3PresignUploadPart(
  s3: S3Client,
  bucket: string,
  key: string,
  uploadId: string,
  partNumber: number
): Promise<string> {
  const cmd = new UploadPartCommand({
    Bucket: bucket,
    Key: key,
    UploadId: uploadId,
    PartNumber: partNumber,
  });
  return getSignedUrl(s3, cmd, { expiresIn: PRESIGN_PART_EXPIRES_SEC });
}

export async function s3ListMultipartParts(
  s3: S3Client,
  bucket: string,
  key: string,
  uploadId: string
): Promise<{ PartNumber: number; ETag: string }[]> {
  const parts: { PartNumber: number; ETag: string }[] = [];
  let marker: string | undefined;
  for (let page = 0; page < 50; page++) {
    const out = await s3.send(
      new ListPartsCommand({
        Bucket: bucket,
        Key: key,
        UploadId: uploadId,
        PartNumberMarker: marker,
      })
    );
    for (const p of out.Parts ?? []) {
      if (typeof p.PartNumber === "number" && p.ETag) {
        parts.push({ PartNumber: p.PartNumber, ETag: p.ETag });
      }
    }
    if (!out.IsTruncated) break;
    marker = out.NextPartNumberMarker;
    if (!marker) break;
  }
  return parts;
}

function etagUsable(etag: string | undefined): boolean {
  const t = (etag ?? "").trim();
  return Boolean(t) && t !== "missing" && t !== "unknown";
}

export async function s3CompleteMultipartUpload(
  s3: S3Client,
  bucket: string,
  key: string,
  uploadId: string,
  parts: { PartNumber: number; ETag: string }[]
): Promise<void> {
  const tryComplete = async (list: { PartNumber: number; ETag: string }[]) => {
    const sorted = [...list].sort((a, b) => a.PartNumber - b.PartNumber);
    await s3.send(
      new CompleteMultipartUploadCommand({
        Bucket: bucket,
        Key: key,
        UploadId: uploadId,
        MultipartUpload: {
          Parts: sorted.map((p) => ({
            PartNumber: p.PartNumber,
            ETag: p.ETag,
          })),
        },
      })
    );
  };

  const clientParts = parts.filter((p) => etagUsable(p.ETag));
  let lastError: unknown;

  if (clientParts.length === parts.length && clientParts.length > 0) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        await tryComplete(clientParts);
        return;
      } catch (e) {
        lastError = e;
        await sleep(400 * (attempt + 1));
      }
    }
  }

  try {
    const listed = await s3ListMultipartParts(s3, bucket, key, uploadId);
    if (listed.length > 0) {
      await tryComplete(listed);
      return;
    }
  } catch (e) {
    lastError = e;
  }

  throw lastError instanceof Error ? lastError : new Error("CompleteMultipartUpload failed");
}

export async function s3AbortMultipartUpload(
  s3: S3Client,
  bucket: string,
  key: string,
  uploadId: string
): Promise<void> {
  await s3.send(
    new AbortMultipartUploadCommand({
      Bucket: bucket,
      Key: key,
      UploadId: uploadId,
    })
  );
}

export async function s3HeadObjectWithRetry(
  s3: S3Client,
  bucket: string,
  key: string
): Promise<{ ContentLength?: number }> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      return await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    } catch (e) {
      lastError = e;
      await sleep(350 * (attempt + 1));
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Object not found in storage");
}

export function multipartPartSignExpiresSec(): number {
  return PRESIGN_PART_EXPIRES_SEC;
}
