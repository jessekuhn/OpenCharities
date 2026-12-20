import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { getDataDir } from "@/lib/config";
import { MAX_DOCUMENT_BYTES, sniffDocumentType, type PayoutDocument } from "./proofs";

/** US-27: proof documents as files under <data dir>/documents/<fundraiser>/<id>. Never public. */
function dir(fundraiserId: string): string {
  return path.resolve(/*turbopackIgnore: true*/ process.cwd(), getDataDir(), "documents", fundraiserId);
}

export type DocumentProblem = "document_missing" | "document_too_large" | "document_type";

export async function storeDocument(
  fundraiserId: string,
  file: { name: string; bytes: Uint8Array },
  byName: string,
  at: Date,
  extra: Pick<PayoutDocument, "uploadedBy" | "shareable"> = { uploadedBy: "staff" },
): Promise<{ ok: true; doc: PayoutDocument } | { ok: false; problem: DocumentProblem }> {
  if (file.bytes.length === 0) return { ok: false, problem: "document_missing" };
  if (file.bytes.length > MAX_DOCUMENT_BYTES) return { ok: false, problem: "document_too_large" };
  const type = sniffDocumentType(file.bytes);
  if (!type) return { ok: false, problem: "document_type" };
  const id = randomUUID();
  await mkdir(dir(fundraiserId), { recursive: true });
  await writeFile(path.join(dir(fundraiserId), id), file.bytes);
  const name = file.name.replace(/[^\p{L}\p{N} ._()-]/gu, "_").slice(0, 120) || "document";
  return {
    ok: true,
    doc: { id, name, type, size: file.bytes.length, sha256: createHash("sha256").update(file.bytes).digest("hex"), uploadedAt: at.toISOString(), uploadedByName: byName, ...extra },
  };
}

export async function readDocument(fundraiserId: string, id: string): Promise<Buffer | null> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  try {
    return await readFile(path.join(dir(fundraiserId), id));
  } catch {
    return null;
  }
}
