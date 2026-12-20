import { requireStaff } from "@/features/auth";
import { getPayoutRunRepository } from "@/features/payout-runs/get-repository";
import { readDocument } from "@/features/payout-runs/documents";

/** US-27: staff of the run's fundraiser open a proof document; nobody else can. */
export async function GET(_request: Request, { params }: { params: Promise<{ locale: string; id: string; docId: string }> }) {
  const { locale, id, docId } = await params;
  const staff = await requireStaff(locale, `/runs/${id}`);
  const run = await getPayoutRunRepository(staff.fundraiserId).get(id);
  const doc = run?.payouts.flatMap((p) => p.documents ?? []).find((d) => d.id === docId);
  const bytes = doc ? await readDocument(staff.fundraiserId, doc.id) : null;
  if (!doc || !bytes) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": doc.type,
      "Content-Disposition": `inline; filename="${doc.name.replace(/"/g, "")}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
