function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function xhrPut(
  url: string,
  body: Blob,
  headers: Record<string, string> | undefined,
  onProgress?: (loaded: number, total: number) => void
): Promise<{ status: number; etag: string | null }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.timeout = 0;
    if (headers) {
      for (const [k, v] of Object.entries(headers)) {
        if (v) xhr.setRequestHeader(k, v);
      }
    }
    xhr.upload.onprogress = (ev) => {
      const total = ev.lengthComputable ? ev.total : body.size;
      onProgress?.(ev.loaded, total > 0 ? total : body.size);
    };
    xhr.onload = () => {
      resolve({ status: xhr.status, etag: xhr.getResponseHeader("ETag") });
    };
    xhr.onerror = () => reject(new Error("Network error during upload"));
    xhr.ontimeout = () => reject(new Error("Upload timed out"));
    xhr.send(body);
  });
}

/**
 * PUT a blob/file to a Wasabi presigned URL with retries.
 * Progress can sit near 99–100% until the storage response arrives — that is expected.
 */
export async function putBlobWithRetry(
  url: string,
  body: Blob,
  options?: {
    headers?: Record<string, string>;
    retries?: number;
    onProgress?: (loaded: number, total: number) => void;
    requireEtag?: boolean;
  }
): Promise<string | null> {
  const retries = options?.retries ?? 3;
  let lastError: Error | null = null;
  for (let attempt = 0; attempt < retries; attempt++) {
    try {
      const { status, etag } = await xhrPut(url, body, options?.headers, options?.onProgress);
      if (status >= 200 && status < 300) {
        if (options?.requireEtag && !etag) {
          throw new Error("Storage did not return ETag (check bucket CORS ExposeHeaders)");
        }
        return etag;
      }
      lastError = new Error(`Storage returned ${status}`);
      if (status === 403 || status === 400) break;
    } catch (e) {
      lastError = e instanceof Error ? e : new Error("Upload failed");
    }
    if (attempt < retries - 1) await sleep(500 * (attempt + 1) * (attempt + 1));
  }
  throw lastError ?? new Error("Upload failed");
}

export async function putFileWithProgress(
  url: string,
  file: File,
  contentType: string,
  onProgress: (loaded: number, total: number) => void
): Promise<void> {
  await putBlobWithRetry(url, file, {
    headers: { "Content-Type": contentType },
    onProgress,
    retries: 3,
  });
}
