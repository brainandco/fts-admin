import { PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { buildPpReportObjectKey } from "@/lib/employee-files/pp-reports-storage";
import { PERMISSION_EMPLOYEE_FILES_MANAGE } from "@/lib/rbac/permission-codes";
import { can } from "@/lib/rbac/permissions";
import {
  getWasabiEmployeeFileMaxBytes,
  getWasabiPpReportsBucket,
  getWasabiPpReportsS3Client,
  isPpReportsBucketConfigured,
} from "@/lib/wasabi/s3-client";
import { singlePutPresignExpiresSec } from "@/lib/wasabi/s3-multipart-constants";
import { NextResponse } from "next/server";

const MAX_ITEMS = 100;

type ItemIn = {
  fileName?: string;
  contentType?: string | null;
  byteSize?: number | null;
  relativePath?: string | null;
};

type Body = {
  defaultRelativePath?: string | null;
  items?: ItemIn[];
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

  const rawItems = Array.isArray(body.items) ? body.items : [];
  if (rawItems.length === 0) {
    return NextResponse.json({ message: "items must be a non-empty array" }, { status: 400 });
  }
  if (rawItems.length > MAX_ITEMS) {
    return NextResponse.json({ message: `At most ${MAX_ITEMS} files per batch` }, { status: 400 });
  }

  const defaultRel = body.defaultRelativePath != null ? String(body.defaultRelativePath) : "";
  const maxB = getWasabiEmployeeFileMaxBytes();

  type Prepared = {
    index: number;
    fileName: string;
    contentType: string;
    byteSize: number | null;
    storageKey: string;
  };

  const prepared: Prepared[] = [];
  for (let i = 0; i < rawItems.length; i++) {
    const it = rawItems[i]!;
    const fileName = String(it.fileName ?? "").trim();
    if (!fileName) {
      return NextResponse.json({ message: `Row ${i + 1}: fileName is required` }, { status: 400 });
    }
    const contentType = String(it.contentType ?? "application/octet-stream").trim() || "application/octet-stream";
    const byteSize = typeof it.byteSize === "number" && Number.isFinite(it.byteSize) ? Math.floor(it.byteSize) : null;
    if (maxB > 0 && byteSize != null && byteSize > maxB) {
      return NextResponse.json({ message: `Row ${i + 1}: exceeds maximum size (${maxB} bytes)` }, { status: 400 });
    }
    const rel = (it.relativePath?.trim() || defaultRel.trim() || null) as string | null;
    let storageKey: string;
    try {
      storageKey = buildPpReportObjectKey(rel, fileName);
    } catch (e) {
      return NextResponse.json(
        { message: e instanceof Error ? e.message : `Row ${i + 1}: invalid upload` },
        { status: 400 }
      );
    }
    prepared.push({ index: i, fileName, contentType, byteSize, storageKey });
  }

  try {
    const s3 = getWasabiPpReportsS3Client();
    const bucket = getWasabiPpReportsBucket()!;
    const uploads = await Promise.all(
      prepared.map(async (p) => {
        const expiresIn = singlePutPresignExpiresSec(p.byteSize);
        const cmd = new PutObjectCommand({
          Bucket: bucket,
          Key: p.storageKey,
          ContentType: p.contentType,
        });
        const uploadUrl = await getSignedUrl(s3, cmd, { expiresIn });
        return {
          index: p.index,
          uploadUrl,
          storageKey: p.storageKey,
          fileName: p.fileName,
          headers: { "Content-Type": p.contentType },
          expiresIn,
        };
      })
    );
    return NextResponse.json({ uploads: uploads.sort((a, b) => a.index - b.index) });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Presign batch failed";
    return NextResponse.json({ message: msg }, { status: 500 });
  }
}
