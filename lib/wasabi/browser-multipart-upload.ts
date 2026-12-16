import {
  defaultMultipartPartUrlBatchSize,
  defaultMultipartPutConcurrency,
  fileRequiresMultipartUpload,
  multipartPartCount,
  multipartPartSizeBytesForFile,
} from "@/lib/wasabi/s3-multipart-constants";
import { putBlobWithRetry } from "@/lib/wasabi/browser-put";
import { runPool } from "@/lib/employee-files/concurrency-pool";

export { fileRequiresMultipartUpload };

type PartUrlRow = { partNumber: number; uploadUrl: string };

async function putPartBlob(url: string, blob: Blob, onPartProgress: (loaded: number, total: number) => void): Promise<string> {
  const etag = await putBlobWithRetry(url, blob, {
    onProgress: onPartProgress,
    requireEtag: false,
    retries: 4,
  });
  // CORS that omits ExposeHeaders ETag still uploaded the part; complete uses ListParts.
  return etag && etag.trim() ? etag : "missing";
}

async function fetchPartUploadUrls(
  apiBase: string,
  body: Record<string, unknown>,
  partNumbers: number[]
): Promise<Map<number, string>> {
  const urlRes = await fetch(`${apiBase}/multipart-part-urls`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...body, partNumbers }),
  });
  const urlJson = await urlRes.json().catch(() => ({}));
  if (!urlRes.ok) {
    throw new Error(
      typeof (urlJson as { message?: string }).message === "string"
        ? (urlJson as { message: string }).message
        : "Part URL request failed"
    );
  }
  const rows = (urlJson as { parts?: PartUrlRow[] }).parts ?? [];
  return new Map(rows.map((r) => [r.partNumber, r.uploadUrl] as const));
}

async function completeMultipart(apiBase: string, body: Record<string, unknown>): Promise<void> {
  let lastMessage = "Multipart complete failed";
  for (let attempt = 0; attempt < 3; attempt++) {
    const completeRes = await fetch(`${apiBase}/multipart-complete`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const completeJson = await completeRes.json().catch(() => ({}));
    if (completeRes.ok) return;
    lastMessage =
      typeof (completeJson as { message?: string }).message === "string"
        ? (completeJson as { message: string }).message
        : "Multipart complete failed";
    if (completeRes.status === 400 || completeRes.status === 403 || completeRes.status === 404) {
      throw new Error(lastMessage);
    }
    await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
  }
  throw new Error(lastMessage);
}

async function uploadAllPartsParallel(args: {
  apiBase: string;
  partUrlBody: Record<string, unknown>;
  file: File;
  partSizeBytes: number;
  partCount: number;
  partUrlBatchSize: number;
  partPutConcurrency: number;
  onProgress?: (loaded: number, total: number) => void;
}): Promise<{ PartNumber: number; ETag: string }[]> {
  const { apiBase, partUrlBody, file, partSizeBytes, partCount, partUrlBatchSize, partPutConcurrency, onProgress } =
    args;
  const total = file.size;
  const etags: { PartNumber: number; ETag: string }[] = [];
  let completedBytes = 0;
  const partProgressBase = new Map<number, number>();

  const reportOverall = () => {
    let sum = completedBytes;
    for (const v of partProgressBase.values()) sum += v;
    const shown = Math.min(sum, total);
    onProgress?.(shown >= total ? Math.max(0, total - 1) : shown, total);
  };

  const batchStarts: number[] = [];
  for (let s = 1; s <= partCount; s += partUrlBatchSize) {
    batchStarts.push(s);
  }

  let nextUrlsPromise: Promise<Map<number, string>> | null = null;

  for (let bi = 0; bi < batchStarts.length; bi++) {
    const batchStart = batchStarts[bi]!;
    const batchEnd = Math.min(batchStart + partUrlBatchSize - 1, partCount);
    const partNumbers: number[] = [];
    for (let p = batchStart; p <= batchEnd; p++) partNumbers.push(p);

    const byPart = nextUrlsPromise
      ? await nextUrlsPromise
      : await fetchPartUploadUrls(apiBase, partUrlBody, partNumbers);
    nextUrlsPromise = null;

    if (bi + 1 < batchStarts.length) {
      const nextStart = batchStarts[bi + 1]!;
      const nextEnd = Math.min(nextStart + partUrlBatchSize - 1, partCount);
      const nextParts: number[] = [];
      for (let p = nextStart; p <= nextEnd; p++) nextParts.push(p);
      nextUrlsPromise = fetchPartUploadUrls(apiBase, partUrlBody, nextParts);
    } else {
      nextUrlsPromise = null;
    }

    const putOne = async (partNumber: number) => {
      const uploadUrl = byPart.get(partNumber);
      if (!uploadUrl) throw new Error(`Missing presigned URL for part ${partNumber}`);
      const start = (partNumber - 1) * partSizeBytes;
      const end = Math.min(start + partSizeBytes, total);
      const blob = file.slice(start, end);
      partProgressBase.set(partNumber, 0);
      const etag = await putPartBlob(uploadUrl, blob, (loaded) => {
        partProgressBase.set(partNumber, loaded);
        reportOverall();
      });
      partProgressBase.delete(partNumber);
      completedBytes += blob.size;
      reportOverall();
      return { PartNumber: partNumber, ETag: etag };
    };

    const batchResults = await runPool(partNumbers, partPutConcurrency, putOne);
    for (const r of batchResults.sort((a, b) => a.PartNumber - b.PartNumber)) {
      etags.push(r);
    }
  }

  return etags;
}

export async function browserUploadPpReportMultipart(args: {
  file: File;
  apiBase?: string;
  defaultRelativePath?: string | null;
  relativePath?: string | null;
  partUrlBatchSize?: number;
  partPutConcurrency?: number;
  onProgress?: (loaded: number, total: number) => void;
}): Promise<void> {
  const apiBase = (args.apiBase ?? "/api/employee-files/pp-reports").replace(/\/$/, "");
  const { file, defaultRelativePath, relativePath, onProgress } = args;
  const partUrlBatch = args.partUrlBatchSize ?? defaultMultipartPartUrlBatchSize();
  const partConcurrency = args.partPutConcurrency ?? defaultMultipartPutConcurrency();
  const total = file.size;
  if (!fileRequiresMultipartUpload(total)) {
    throw new Error("browserUploadPpReportMultipart: file is below multipart threshold");
  }

  const partSizeBytes = multipartPartSizeBytesForFile(total);
  const partCount = multipartPartCount(total, partSizeBytes);

  const initRes = await fetch(`${apiBase}/multipart-init`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      fileName: file.name,
      contentType: file.type || "application/octet-stream",
      byteSize: total,
      defaultRelativePath: defaultRelativePath ?? null,
      relativePath: relativePath ?? null,
    }),
  });
  const initJson = await initRes.json().catch(() => ({}));
  if (!initRes.ok) {
    throw new Error(
      typeof (initJson as { message?: string }).message === "string"
        ? (initJson as { message: string }).message
        : "Multipart init failed"
    );
  }
  const uploadId = String((initJson as { uploadId?: string }).uploadId ?? "");
  const storageKey = String((initJson as { storageKey?: string }).storageKey ?? "");
  const serverPartSize = (initJson as { partSizeBytes?: number }).partSizeBytes;
  if (!uploadId || !storageKey || typeof serverPartSize !== "number") {
    throw new Error("Multipart init returned invalid payload");
  }
  if (serverPartSize !== partSizeBytes) {
    throw new Error("Multipart part size mismatch (client/server)");
  }

  const etags = await uploadAllPartsParallel({
    apiBase,
    partUrlBody: { storageKey, uploadId },
    file,
    partSizeBytes,
    partCount,
    partUrlBatchSize: partUrlBatch,
    partPutConcurrency: partConcurrency,
    onProgress,
  });

  await completeMultipart(apiBase, { storageKey, uploadId, parts: etags });
  onProgress?.(total, total);
}

export async function browserUploadEmployeePersonalMultipart(args: {
  apiBase: string;
  file: File;
  id: string;
  partSizeBytes: number;
  partCount: number;
  partAndCompleteExtra?: Record<string, unknown>;
  partUrlBatchSize?: number;
  partPutConcurrency?: number;
  onProgress?: (loaded: number, total: number) => void;
}): Promise<void> {
  const { apiBase, file, id, partSizeBytes, partCount, onProgress, partAndCompleteExtra } = args;
  const extra = partAndCompleteExtra ?? {};
  const partUrlBatch = args.partUrlBatchSize ?? defaultMultipartPartUrlBatchSize();
  const partConcurrency = args.partPutConcurrency ?? defaultMultipartPutConcurrency();
  const total = file.size;

  const etags = await uploadAllPartsParallel({
    apiBase,
    partUrlBody: { ...extra, id },
    file,
    partSizeBytes,
    partCount,
    partUrlBatchSize: partUrlBatch,
    partPutConcurrency: partConcurrency,
    onProgress,
  });

  await completeMultipart(apiBase, { ...extra, id, parts: etags });
  onProgress?.(total, total);
}

export async function employeePersonalMultipartFullUpload(args: {
  apiBase: string;
  file: File;
  initPayload: Record<string, unknown>;
  partAndCompleteExtra?: Record<string, unknown>;
  partUrlBatchSize?: number;
  partPutConcurrency?: number;
  onProgress?: (loaded: number, total: number) => void;
}): Promise<void> {
  const { apiBase, file, initPayload, partAndCompleteExtra, onProgress } = args;
  const initRes = await fetch(`${apiBase}/multipart-init`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...initPayload,
      fileName: file.name,
      contentType: file.type || "application/octet-stream",
      byteSize: file.size,
    }),
  });
  const initJson = await initRes.json().catch(() => ({}));
  if (!initRes.ok) {
    throw new Error(
      typeof (initJson as { message?: string }).message === "string"
        ? (initJson as { message: string }).message
        : "Multipart init failed"
    );
  }
  const id = String((initJson as { id?: string }).id ?? "");
  const partSizeBytes = (initJson as { partSizeBytes?: number }).partSizeBytes;
  const partCount = (initJson as { partCount?: number }).partCount;
  if (!id || typeof partSizeBytes !== "number" || typeof partCount !== "number") {
    throw new Error("Multipart init returned invalid payload");
  }
  await browserUploadEmployeePersonalMultipart({
    apiBase,
    file,
    id,
    partSizeBytes,
    partCount,
    partAndCompleteExtra,
    partUrlBatchSize: args.partUrlBatchSize ?? defaultMultipartPartUrlBatchSize(),
    partPutConcurrency: args.partPutConcurrency ?? defaultMultipartPutConcurrency(),
    onProgress,
  });
}
