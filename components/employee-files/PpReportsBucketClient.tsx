"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { EMPLOYEE_UPLOAD_ALLOWED_EXTENSIONS_HELP } from "@/lib/employee-files/storage";
import { adminPpReportsUploadFilesBatch } from "@/lib/employee-files/pp-reports-batch-upload";
import { stickyActionsTdClass, stickyActionsThClassRight } from "@/components/ui/table-sticky-actions";
import { DEFAULT_PAGE_SIZE, PAGE_SIZE_OPTIONS, totalPages as calcTotalPages } from "@/lib/ui/list-pagination";

const API = "/api/employee-files/pp-reports";

type BrowseFolder = { type: "folder"; name: string; path: string };
type BrowseFile = {
  type: "file";
  name: string;
  key: string;
  size: number | null;
  lastModified: string | null;
};

function formatBytes(n: number | null): string {
  if (n == null || n < 0) return "—";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export function PpReportsBucketClient({ configured }: { configured: boolean }) {
  const [browsePath, setBrowsePath] = useState("");
  const [folders, setFolders] = useState<BrowseFolder[]>([]);
  const [files, setFiles] = useState<BrowseFile[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [newFolderName, setNewFolderName] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploadBusy, setUploadBusy] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{ loaded: number; total: number; label: string } | null>(null);

  const [selectedZipPaths, setSelectedZipPaths] = useState<string[]>([]);
  const [zipBulkBusy, setZipBulkBusy] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [nameQuery, setNameQuery] = useState("");
  const [nameQueryDraft, setNameQueryDraft] = useState("");

  const loadBrowse = useCallback(async () => {
    if (!configured) return;
    setLoading(true);
    setError("");
    try {
      const q = browsePath ? `?path=${encodeURIComponent(browsePath)}` : "";
      const res = await fetch(`${API}/browse${q}`);
      const data = (await res.json().catch(() => ({}))) as { message?: string };
      if (!res.ok) {
        const msg = typeof data.message === "string" && data.message.trim() ? data.message.trim() : "";
        throw new Error(msg || `Browse failed (HTTP ${res.status}). Check WASABI_PP_REPORTS_BUCKET and Wasabi credentials.`);
      }
      setFolders((data as { folders?: BrowseFolder[] }).folders ?? []);
      setFiles((data as { files?: BrowseFile[] }).files ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Browse failed");
      setFolders([]);
      setFiles([]);
    } finally {
      setLoading(false);
    }
  }, [browsePath, configured]);

  useEffect(() => {
    void loadBrowse();
  }, [loadBrowse]);

  useEffect(() => {
    setSelectedZipPaths([]);
    setPage(1);
    setNameQuery("");
    setNameQueryDraft("");
  }, [browsePath]);

  const filteredFolders = useMemo(() => {
    const q = nameQuery.trim().toLowerCase();
    if (!q) return folders;
    return folders.filter((f) => f.name.toLowerCase().includes(q));
  }, [folders, nameQuery]);

  const filteredFiles = useMemo(() => {
    const q = nameQuery.trim().toLowerCase();
    if (!q) return files;
    return files.filter((f) => f.name.toLowerCase().includes(q));
  }, [files, nameQuery]);

  const totalRows = filteredFolders.length + filteredFiles.length;
  const pages = calcTotalPages(totalRows, pageSize);
  const currentPage = Math.min(Math.max(1, page), pages);

  useEffect(() => {
    if (page !== currentPage) setPage(currentPage);
  }, [page, currentPage]);

  const pageFolders = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    const end = start + pageSize;
    if (start >= filteredFolders.length) return [];
    return filteredFolders.slice(start, Math.min(end, filteredFolders.length));
  }, [filteredFolders, currentPage, pageSize]);

  const pageFiles = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    const end = start + pageSize;
    if (end <= filteredFolders.length) return [];
    const fileStart = Math.max(0, start - filteredFolders.length);
    const fileEnd = end - filteredFolders.length;
    return filteredFiles.slice(fileStart, fileEnd);
  }, [filteredFolders.length, filteredFiles, currentPage, pageSize]);

  const startItem = totalRows === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endItem = Math.min(currentPage * pageSize, totalRows);

  function toggleZipFolderSelection(folderPath: string) {
    setSelectedZipPaths((prev) =>
      prev.includes(folderPath) ? prev.filter((p) => p !== folderPath) : [...prev, folderPath]
    );
  }

  function triggerFolderZipDownload(folderPath: string) {
    const u = new URL(`${API}/folder-zip`, window.location.origin);
    u.searchParams.set("path", folderPath);
    window.location.href = u.toString();
  }

  async function copyFolderDownloadLink(folderPath: string) {
    setMsg("");
    setError("");
    try {
      const res = await fetch(`${API}/folder-zip/token`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: folderPath }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        message?: string;
        url?: string;
        folderLabel?: string;
        zipFileName?: string;
      };
      if (!res.ok) throw new Error(data.message || "Could not create link");
      if (!data.url) throw new Error("Bad response");
      await navigator.clipboard.writeText(data.url);
      setMsg(
        `Download link copied. The URL includes “${data.folderLabel ?? "folder"}” so you can find it in chat search; download opens as ${data.zipFileName ?? "folder.zip"} (no portal login).`
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Copy failed");
    }
  }

  async function downloadSelectedFoldersZip() {
    if (selectedZipPaths.length === 0) return;
    setZipBulkBusy(true);
    setMsg("");
    setError("");
    try {
      const res = await fetch(`${API}/folder-zip-multi`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paths: selectedZipPaths }),
      });
      const ct = res.headers.get("Content-Type") ?? "";
      if (!res.ok) {
        const data = ct.includes("application/json") ? await res.json().catch(() => ({})) : {};
        throw new Error((data as { message?: string }).message || "Download failed");
      }
      const blob = await res.blob();
      const cd = res.headers.get("Content-Disposition");
      let filename = "folders.zip";
      if (cd) {
        const star = /filename\*=UTF-8''([^;]+)/i.exec(cd);
        const plain = /filename="([^"]+)"/i.exec(cd);
        if (star?.[1]) filename = decodeURIComponent(star[1]);
        else if (plain?.[1]) filename = plain[1];
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      setMsg(`Download started (${selectedZipPaths.length} folder${selectedZipPaths.length === 1 ? "" : "s"}).`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Download failed");
    } finally {
      setZipBulkBusy(false);
    }
  }

  async function createProjectFolder() {
    const name = newFolderName.trim().replace(/[^\w.\-()+ @&$=!*,?:;/]/g, "_").slice(0, 120);
    if (!name) {
      setError("Enter a project folder name.");
      return;
    }
    const relativePath = browsePath ? `${browsePath}/${name}` : name;
    setUploadBusy(true);
    setError("");
    setMsg("");
    try {
      const res = await fetch(`${API}/folders`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ relativePath }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((data as { message?: string }).message || "Create failed");
      setMsg(`Folder “${name}” created.`);
      setNewFolderName("");
      await loadBrowse();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Create failed");
    } finally {
      setUploadBusy(false);
    }
  }

  async function uploadFiles(fl: FileList | null) {
    if (!fl?.length) return;
    const files = Array.from(fl);
    const totals = files.map((f) => f.size);
    const loaded = files.map(() => 0);
    const grandTotal = totals.reduce((a, b) => a + b, 0) || 1;
    setUploadBusy(true);
    setError("");
    setMsg("");
    setUploadProgress({ loaded: 0, total: grandTotal, label: `0 / ${files.length} files` });
    try {
      const result = await adminPpReportsUploadFilesBatch(
        files.map((file) => ({ file })),
        {
          defaultRelativePath: browsePath.trim() || undefined,
          callbacks: {
            onFileProgress: (index, fileLoaded, fileTotal) => {
              loaded[index] = fileLoaded;
              const sum = loaded.reduce((a, b) => a + b, 0);
              setUploadProgress({
                loaded: sum,
                total: Math.max(grandTotal, fileTotal),
                label: `${files[index]?.name ?? "file"}`,
              });
            },
            onFileStatus: (index, status) => {
              if (status === "done") loaded[index] = totals[index] ?? loaded[index] ?? 0;
            },
          },
        }
      );
      if (result.failed.length) {
        setError(result.failed.slice(0, 6).map((x) => `${x.name}: ${x.message}`).join(" · "));
      }
      if (result.uploaded > 0) {
        setMsg(`Uploaded ${result.uploaded} file(s).${result.failed.length ? ` ${result.failed.length} failed.` : ""}`);
        await loadBrowse();
      } else if (!result.failed.length) {
        setMsg("No files uploaded.");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploadBusy(false);
      setUploadProgress(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function deleteFile(key: string, label: string) {
    if (!globalThis.confirm(`Delete “${label}”?`)) return;
    setUploadBusy(true);
    setError("");
    try {
      const res = await fetch(`${API}/delete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((data as { message?: string }).message || "Delete failed");
      setMsg("Deleted.");
      await loadBrowse();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Delete failed");
    } finally {
      setUploadBusy(false);
    }
  }

  async function downloadFile(key: string) {
    const res = await fetch(`${API}/download?key=${encodeURIComponent(key)}`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError((data as { message?: string }).message || "Download failed");
      return;
    }
    const u = (data as { downloadUrl?: string }).downloadUrl;
    if (u) globalThis.open(u, "_blank", "noopener,noreferrer");
  }

  const crumbs = browsePath ? browsePath.split("/").filter(Boolean) : [];

  if (!configured) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
        PP final reports storage is not configured. Set <span className="font-mono">WASABI_PP_REPORTS_BUCKET</span> on the
        admin server. Optionally set <span className="font-mono">WASABI_PP_REPORTS_ACCESS_KEY</span> and related vars for a
        dedicated PP Wasabi user; otherwise the employee-files credentials are used.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900">{error}</div>
      ) : null}
      {msg && !error ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">{msg}</div>
      ) : null}

      <div className="rounded-xl border border-zinc-200 bg-white p-4">
        <p className="text-sm text-zinc-700">
          Browse and manage the dedicated Wasabi bucket where Post Processors upload <strong>final reports</strong> (project
          folders). This is separate from regional employee field files.
        </p>
        <p className="mt-2 rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2 text-[11px] text-zinc-700">
          Allowed types: {EMPLOYEE_UPLOAD_ALLOWED_EXTENSIONS_HELP}
        </p>

        <nav className="mt-3 flex flex-wrap items-center gap-1 text-xs text-zinc-600">
          <button type="button" className="font-medium text-indigo-600 hover:underline" onClick={() => setBrowsePath("")}>
            Root
          </button>
          {crumbs.map((part, i) => {
            const prefix = crumbs.slice(0, i + 1).join("/");
            return (
              <span key={prefix} className="flex items-center gap-1">
                <span className="text-zinc-400">/</span>
                <button type="button" className="hover:text-indigo-600 hover:underline" onClick={() => setBrowsePath(prefix)}>
                  {part}
                </button>
              </span>
            );
          })}
        </nav>

        <div className="mt-3 flex flex-wrap items-end gap-2">
          <input
            type="text"
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            placeholder="New project folder name"
            disabled={uploadBusy}
            className="min-w-[200px] flex-1 rounded-lg border border-zinc-300 px-3 py-2 text-sm"
          />
          <button
            type="button"
            onClick={() => void createProjectFolder()}
            disabled={uploadBusy}
            className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            Create folder
          </button>
          <input ref={fileRef} type="file" multiple className="sr-only" disabled={uploadBusy} onChange={(e) => void uploadFiles(e.target.files)} />
          <button
            type="button"
            disabled={uploadBusy}
            onClick={() => fileRef.current?.click()}
            className="rounded-lg border border-indigo-300 bg-indigo-50 px-4 py-2 text-sm font-medium text-indigo-900 disabled:opacity-50"
          >
            Upload files here
          </button>
        </div>

        {uploadProgress ? (
          <div className="mt-3 rounded-lg border border-indigo-100 bg-indigo-50/70 px-3 py-2">
            <div className="flex items-center justify-between text-xs text-indigo-950">
              <span className="truncate pr-2">{uploadProgress.label}</span>
              <span className="font-medium">
                {Math.min(100, Math.round((100 * uploadProgress.loaded) / Math.max(1, uploadProgress.total)))}%
              </span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-indigo-100">
              <div
                className="h-full rounded-full bg-indigo-600 transition-[width]"
                style={{
                  width: `${Math.min(100, Math.max(0, (100 * uploadProgress.loaded) / Math.max(1, uploadProgress.total)))}%`,
                }}
              />
            </div>
          </div>
        ) : null}

        {selectedZipPaths.length > 0 ? (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-indigo-100 bg-indigo-50/80 px-3 py-2 text-xs text-indigo-950">
            <span className="font-medium">
              {selectedZipPaths.length} folder{selectedZipPaths.length === 1 ? "" : "s"} selected for ZIP
            </span>
            <button
              type="button"
              disabled={zipBulkBusy || uploadBusy}
              onClick={() => void downloadSelectedFoldersZip()}
              className="rounded-md bg-indigo-600 px-2.5 py-1 font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {zipBulkBusy ? "Preparing…" : "Download selected as ZIP"}
            </button>
            <button
              type="button"
              disabled={zipBulkBusy}
              onClick={() => setSelectedZipPaths([])}
              className="rounded-md border border-indigo-200 bg-white px-2.5 py-1 font-medium text-indigo-800 hover:bg-indigo-100 disabled:opacity-50"
            >
              Clear selection
            </button>
          </div>
        ) : null}

        <form
          className="mt-3 flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            setNameQuery(nameQueryDraft.trim());
          }}
        >
          <div className="min-w-[180px] flex-1">
            <label htmlFor="pp-reports-name-q" className="mb-1 block text-xs font-medium text-zinc-500">
              Filter by name
            </label>
            <input
              id="pp-reports-name-q"
              type="search"
              value={nameQueryDraft}
              onChange={(e) => setNameQueryDraft(e.target.value)}
              placeholder="Folder or file name…"
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
            />
          </div>
          <button type="submit" className="rounded-lg bg-zinc-900 px-3 py-2 text-sm font-medium text-white hover:bg-zinc-800">
            Filter
          </button>
          {nameQuery ? (
            <button
              type="button"
              onClick={() => {
                setNameQueryDraft("");
                setNameQuery("");
                setPage(1);
              }}
              className="rounded-lg border border-zinc-200 px-3 py-2 text-sm text-zinc-700 hover:bg-zinc-50"
            >
              Clear
            </button>
          ) : null}
          <div>
            <label htmlFor="pp-reports-page-size" className="mb-1 block text-xs font-medium text-zinc-500">
              Per page
            </label>
            <select
              id="pp-reports-page-size"
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              className="rounded-lg border border-zinc-300 px-3 py-2 text-sm"
            >
              {PAGE_SIZE_OPTIONS.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>
        </form>

        {loading ? (
          <p className="mt-4 text-sm text-zinc-500">Loading…</p>
        ) : (
          <>
            <div className="mt-4 overflow-x-auto rounded-lg border border-zinc-100">
              <table className="w-full min-w-[480px] text-sm">
                <thead>
                  <tr className="border-b border-zinc-200 bg-zinc-50">
                    <th className="w-10 px-2 py-2 text-center font-medium text-zinc-800">
                      <span className="sr-only">Include in multi-folder ZIP</span>
                    </th>
                    <th className="px-3 py-2 text-left font-medium text-zinc-800">Name</th>
                    <th className="px-3 py-2 text-left font-medium text-zinc-800">Size</th>
                    <th className={stickyActionsThClassRight}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {pageFolders.map((f) => (
                    <tr key={f.path} className="group border-b border-zinc-100">
                      <td className="w-10 px-2 py-2 text-center align-middle" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          className="h-4 w-4 rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500"
                          checked={selectedZipPaths.includes(f.path)}
                          disabled={uploadBusy}
                          title="Include in multi-folder ZIP download"
                          aria-label={`Include folder ${f.name} in ZIP bundle`}
                          onChange={() => toggleZipFolderSelection(f.path)}
                        />
                      </td>
                      <td className="px-3 py-2">
                        <button
                          type="button"
                          className="font-medium text-indigo-600 hover:underline"
                          onClick={() => setBrowsePath(f.path)}
                        >
                          {f.name}/
                        </button>
                      </td>
                      <td className="px-3 py-2 text-zinc-500">—</td>
                      <td className={stickyActionsTdClass({ align: "right", compact: true })}>
                        <span className="inline-flex flex-wrap items-center justify-end gap-x-2 gap-y-1 text-xs">
                          <button
                            type="button"
                            disabled={uploadBusy}
                            onClick={() => triggerFolderZipDownload(f.path)}
                            className="font-medium text-indigo-600 hover:underline disabled:opacity-50"
                          >
                            Download zip
                          </button>
                          <span className="text-zinc-300">|</span>
                          <button
                            type="button"
                            disabled={uploadBusy}
                            onClick={() => void copyFolderDownloadLink(f.path)}
                            className="font-medium text-indigo-600 hover:underline disabled:opacity-50"
                          >
                            Copy download link
                          </button>
                        </span>
                      </td>
                    </tr>
                  ))}
                  {pageFiles.map((f) => (
                    <tr key={f.key} className="group border-b border-zinc-100">
                      <td className="w-10 px-2 py-2" aria-hidden />
                      <td className="px-3 py-2 font-medium text-zinc-900">{f.name}</td>
                      <td className="px-3 py-2 text-zinc-600">{formatBytes(f.size)}</td>
                      <td className={stickyActionsTdClass({ align: "right", compact: true })}>
                        <button type="button" onClick={() => void downloadFile(f.key)} className="text-indigo-600 hover:underline">
                          Download
                        </button>
                        {" · "}
                        <button
                          type="button"
                          disabled={uploadBusy}
                          onClick={() => void deleteFile(f.key, f.name)}
                          className="text-rose-600 hover:underline disabled:opacity-50"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                  {totalRows === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-3 py-8 text-center text-zinc-500">
                        {nameQuery
                          ? "No folders or files match this filter."
                          : "Empty. Create a project folder or upload files."}
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
            {totalRows > 0 ? (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-zinc-600">
                <span>
                  Showing {startItem}–{endItem} of {totalRows}
                  {nameQuery && totalRows !== folders.length + files.length
                    ? ` (filtered from ${folders.length + files.length})`
                    : null}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage <= 1}
                    className="rounded border border-zinc-300 px-3 py-1.5 disabled:cursor-not-allowed disabled:opacity-50 hover:bg-zinc-50"
                  >
                    Previous
                  </button>
                  <span className="px-2 tabular-nums">
                    Page {currentPage} of {pages}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPage((p) => Math.min(pages, p + 1))}
                    disabled={currentPage >= pages}
                    className="rounded border border-zinc-300 px-3 py-1.5 disabled:cursor-not-allowed disabled:opacity-50 hover:bg-zinc-50"
                  >
                    Next
                  </button>
                </div>
              </div>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
