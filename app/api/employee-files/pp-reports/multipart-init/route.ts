import { buildPpReportObjectKey } from "@/lib/employee-files/pp-reports-storage";
import { PERMISSION_EMPLOYEE_FILES_MANAGE } from "@/lib/rbac/permission-codes";
import { can } from "@/lib/rbac/permissions";
import {
  getWasabiEmployeeFileMaxBytes,
  getWasabiPpReportsBucket,
  getWasabiPpReportsS3Client,
  isPpReportsBucketConfigured,
} from "@/lib/wasabi/s3-client";
import {
  multipartPartCount,
  multipartPartSizeBytesForFile,
  MULTIPART_UPLOAD_THRESHOLD_BYTES,
} from "@/lib/wasabi/s3-multipart-constants";
import { s3CreateMultipartUpload } from "@/lib/wasabi/s3-multipart-server";
import { NextResponse } from "next/server";

type Body = {
  fileName?: string;
  contentType?: string | null;
  byteSize?: number | null;
  relativePath?: string | null;
  defaultRelativePath?: string | null;
};

export async function POST(req: Request) {
  if (!(await can(PERMISSION_EMPLOYEE_FILES_MANAGE))) {
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  }

  if (!isPpReportsBucketConfigured()) {
    return NextResponse.json({ message: "PP reports bucket is not configured." }, { status: 503 });
  }

  let body: Body;
  try {
    body = (await req.json()) as Body;
  } catch {
    return NextResponse.json({ message: "Invalid JSON" }, { status: 400 });
  }

  const fileName = String(body.fileName ?? "").trim();
  if (!fileName) {
    return NextResponse.json({ message: "fileName is required" }, { status: 400 });
  }

  const byteSize = typeof body.byteSize === "number" && Number.isFinite(body.byteSize) ? Math.floor(body.byteSize) : null;
  if (byteSize == null || byteSize <= MULTIPART_UPLOAD_THRESHOLD_BYTES) {
    return NextResponse.json(
      { message: `Multipart is only for files larger than ${MULTIPART_UPLOAD_THRESHOLD_BYTES} bytes` },
      { status: 400 }
    );
  }

  const maxB = getWasabiEmployeeFileMaxBytes();
  if (maxB > 0 && byteSize > maxB) {
    return NextResponse.json({ message: `File exceeds maximum size (${maxB} bytes)` }, { status: 400 });
  }

  const contentType = String(body.contentType ?? "application/octet-stream").trim() || "application/octet-stream";
  const rel = (body.relativePath ?? body.defaultRelativePath ?? null) as string | null;

  let storageKey: string;
  try {
    storageKey = buildPpReportObjectKey(rel, fileName);
  } catch (e) {
    return NextResponse.json({ message: e instanceof Error ? e.message : "Invalid upload" }, { status: 400 });
  }

  const partSizeBytes = multipartPartSizeBytesForFile(byteSize);
  const partCount = multipartPartCount(byteSize, partSizeBytes);

  try {
    const s3 = getWasabiPpReportsS3Client();
    const bucket = getWasabiPpReportsBucket()!;
    const uploadId = await s3CreateMultipartUpload(s3, bucket, storageKey, contentType);
    return NextResponse.json({
      uploadId,
      storageKey,
      partSizeBytes,
      partCount,
      expiresIn: 12 * 3600,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Multipart init failed";
    return NextResponse.json({ message: msg }, { status: 500 });
  }
}
