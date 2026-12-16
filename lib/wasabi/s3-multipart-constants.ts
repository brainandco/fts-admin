/** S3 single-object PUT hard limit (multipart required above this for one PutObject). */
export const S3_SINGLE_PUT_MAX_BYTES = 5 * 1024 * 1024 * 1024;

/** Use parallel multipart uploads above this size (much faster than one long PUT on slow links). */
export const MULTIPART_UPLOAD_THRESHOLD_BYTES = 32 * 1024 * 1024;

const S3_MIN_PART_SIZE_BYTES = 5 * 1024 * 1024;
const S3_MAX_MULTIPART_PARTS = 10_000;

/** Default part size for very large objects (fewer parts, less complete overhead). */
const MULTIPART_PART_SIZE_LARGE_BYTES = 64 * 1024 * 1024;

/**
 * 16 MiB parts: more parallelism on high-latency / regional links, and a failed part retries cheaply.
 */
const MULTIPART_PART_SIZE_DEFAULT_BYTES = 16 * 1024 * 1024;

const TWENTY_GIB = 20 * 1024 * 1024 * 1024;

/** Single PUT presign lifetime. Large files on slow links regularly exceed 1 hour. */
export const SINGLE_PUT_PRESIGN_EXPIRES_SEC = 6 * 3600;

/** Max part-URL API batch. Must stay >= client batch size. */
export const MULTIPART_PART_URL_MAX_PER_REQUEST = 80;

export function fileRequiresMultipartUpload(byteSize: number): boolean {
  return byteSize > MULTIPART_UPLOAD_THRESHOLD_BYTES || byteSize > S3_SINGLE_PUT_MAX_BYTES;
}

/**
 * Size-aware presign expiry (seconds). Assumes a slow ~256 KiB/s floor plus a 1 hour buffer.
 */
export function singlePutPresignExpiresSec(byteSize?: number | null): number {
  if (byteSize == null || !Number.isFinite(byteSize) || byteSize <= 0) {
    return SINGLE_PUT_PRESIGN_EXPIRES_SEC;
  }
  const needed = Math.ceil(byteSize / (256 * 1024)) + 3600;
  return Math.min(12 * 3600, Math.max(SINGLE_PUT_PRESIGN_EXPIRES_SEC, needed));
}

/**
 * Part size: at most 10_000 parts, each part (except last) at least 5 MiB.
 */
export function multipartPartSizeBytesForFile(byteSize: number): number {
  if (!(byteSize > MULTIPART_UPLOAD_THRESHOLD_BYTES)) {
    throw new Error("multipartPartSizeBytesForFile: file size must exceed multipart threshold");
  }
  const minByPartCount = Math.ceil(byteSize / S3_MAX_MULTIPART_PARTS);
  const target = byteSize > TWENTY_GIB ? MULTIPART_PART_SIZE_LARGE_BYTES : MULTIPART_PART_SIZE_DEFAULT_BYTES;
  let partSize = Math.max(target, minByPartCount);
  partSize = Math.ceil(partSize / S3_MIN_PART_SIZE_BYTES) * S3_MIN_PART_SIZE_BYTES;
  return partSize;
}

export function multipartPartCount(byteSize: number, partSizeBytes: number): number {
  return Math.ceil(byteSize / partSizeBytes);
}

/** Parallel part PUTs from the browser (tune per device). */
export function defaultMultipartPutConcurrency(): number {
  if (typeof navigator !== "undefined" && navigator.hardwareConcurrency) {
    return Math.min(16, Math.max(8, Math.floor(navigator.hardwareConcurrency)));
  }
  return 12;
}

/** How many presigned part URLs to fetch per API round-trip. */
export function defaultMultipartPartUrlBatchSize(): number {
  const n = Math.max(40, defaultMultipartPutConcurrency() * 5);
  return Math.min(MULTIPART_PART_URL_MAX_PER_REQUEST, n);
}
