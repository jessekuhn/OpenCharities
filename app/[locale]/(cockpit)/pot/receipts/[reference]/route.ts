import { requireStaff } from "@/features/auth";
import { readDocument } from "@/features/payout-runs/documents";
import { sniffDocumentType } from "@/features/payout-runs/proofs";
import { getPotRepository } from "@/features/pot/get-repository";

/** US-25: a direct use's receipt, for the fundraiser's staff only (donors see "receipt on file", not the file). */
export async function GET(_request: Request, { params }: { params: Promise<{ locale: string; reference: string }> }) {
  const { locale, reference } = await params;
  const staff = await requireStaff(locale, "/pot");
  const use = (await getPotRepository(staff.fundraiserId).movements()).find((m) => m.kind === "direct-use" && m.reference === reference);
  const receipt = use?.directUse?.receipt;
  const bytes = receipt ? await readDocument(staff.fundraiserId, receipt.id) : null;
  const type = bytes ? sniffDocumentType(bytes) : null;
  if (!receipt || !bytes || !type) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": type,
      "Content-Disposition": `inline; filename="${receipt.name.replace(/"/g, "")}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
