import { readDocument } from "@/features/payout-runs/documents";
import { sniffDocumentType } from "@/features/payout-runs/proofs";
import { getProofLinkIndex, loadProof } from "@/features/proof/load";

/** US-29: public on purpose: a document reaches donors only if it is on the proof page (shareable, recipient not sensitive). */
export async function GET(_request: Request, { params }: { params: Promise<{ token: string; docId: string }> }) {
  const { token, docId } = await params;
  const [proof, ref] = await Promise.all([loadProof(token), getProofLinkIndex().byToken(token)]);
  const listed = proof?.payouts.flatMap((p) => p.documents).find((d) => d.id === docId);
  const bytes = listed && ref ? await readDocument(ref.fundraiserId, docId) : null;
  if (!listed || !bytes) return new Response("Not found", { status: 404 });
  const type = sniffDocumentType(bytes);
  if (!type) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": type,
      "Content-Disposition": `inline; filename="${listed.name.replace(/"/g, "")}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
