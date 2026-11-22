import { describe, expect, it } from "vitest";
import { createSimulatedPayoutAdapter } from "@/features/payout-adapter";
import { createFixtureRecipientProvider } from "@/features/payout-planner";
import type { Ngo } from "@/lib/oc-api";
import { createMemoryRunStore } from "./memory-store";
import { approveNgo, confirmPayout, createRun, executeRun, NotAllowedError, type Actor, type PlanningDeps } from "./service";

const MONDAY_MORNING = new Date("2026-11-16T08:00:00Z"); // 10:00 in Windhoek
const planner: Actor = { displayName: "Test Finance Officer", roles: ["planner", "reviewer"], recipientId: null };
const rec001: Actor = { displayName: "Recipient REC-001", roles: ["recipient"], recipientId: "REC-001" };
const rec002: Actor = { displayName: "Recipient REC-002", roles: ["recipient"], recipientId: "REC-002" };

const ngos: Ngo[] = [
  { id: "NGO-001", name: "Test NGO Aurora Relief", country: "NL", kybStatus: "approved", contactEmail: "a@example.org", iban: "NL00TEST1" },
  { id: "NGO-004", name: "Test NGO Dune Relief", country: "NL", kybStatus: "in_review", contactEmail: "d@example.org", iban: "NL00TEST4" },
];

async function deps(now = MONDAY_MORNING): Promise<PlanningDeps> {
  return {
    store: createMemoryRunStore(),
    ngos,
    recipients: await createFixtureRecipientProvider().listAll(),
    now,
    newId: () => "abcdef",
  };
}

const m3Request = { ngoId: "NGO-001", recipientIds: ["REC-001", "REC-002", "REC-003"], amountPerRecipient: "50.00" };

describe("payout runs", () => {
  it("runs the T2-M3 flow: plan, save, execute, recipient confirms", async () => {
    const d = await deps();
    const created = await createRun(m3Request, planner, d);
    expect(created.ok).toBe(true);
    const runId = created.ok ? created.plan.id : "";
    expect(await d.store.potBalanceCents("NGO-001")).toBe(2_350_00);

    const summary = await executeRun(runId, "due", planner, { store: d.store, adapter: createSimulatedPayoutAdapter(), now: d.now });
    expect(summary).toEqual({ sent: 3, failed: 0, waiting: 0 });

    const reference = `${runId}-001`;
    expect((await d.store.getPayout(reference))?.state).toBe("delivered");
    expect(await confirmPayout(reference, true, rec002, d)).toEqual({ ok: false, reason: "not_yours" });
    expect(await confirmPayout(reference, true, rec001, d)).toEqual({ ok: true, state: "confirmed" });

    const payout = await d.store.getPayout(reference);
    expect(payout).toMatchObject({ recipientId: "REC-001", ngoId: "NGO-001", amountCents: 50_00, state: "confirmed" });
    expect(payout?.history.map((h) => h.state)).toEqual(["planned", "sent", "delivered", "confirmed"]);

    // Planners hear about creation, execution and the confirmation; each recipient hears that money is ready.
    const forPlanners = await d.store.listNotifications(["planners"], 10);
    expect(forPlanners.map((n) => n.kind).sort()).toEqual(["payout_confirmed", "run_created", "run_executed"]);
    const forRec001 = await d.store.listNotifications(["recipient:REC-001"], 10);
    expect(forRec001).toMatchObject([{ kind: "payout_ready", params: { reference, amountCents: 50_00 }, href: "/my-payouts" }]);
  });

  it("refuses anyone who is not a planner, and changes nothing (T2-S3)", async () => {
    const d = await deps();
    await expect(createRun(m3Request, null, d)).rejects.toBeInstanceOf(NotAllowedError);
    await expect(createRun(m3Request, rec001, d)).rejects.toBeInstanceOf(NotAllowedError);
    expect(await d.store.listRuns()).toEqual([]);
    expect(await d.store.potBalanceCents("NGO-001")).toBe(2_500_00);
  });

  it("moves the pot balance by exactly the allocated amount (T2-S2e)", async () => {
    const d = await deps();
    const before = await d.store.potBalanceCents("NGO-001");
    await createRun({ ngoId: "NGO-001", recipientIds: ["REC-007"], amountPerRecipient: "15.00" }, planner, d);
    expect(await d.store.potBalanceCents("NGO-001")).toBe(before - 15_00);
    const allocated = (await d.store.potEntries("NGO-001")).filter((e) => e.kind === "allocation");
    expect(allocated.reduce((s, e) => s - e.amountCents, 0)).toBe(15_00);
  });

  it("leaves later days waiting unless the simulation is told to send everything", async () => {
    const d = await deps();
    const ten = ["REC-001", "REC-002", "REC-003", "REC-004", "REC-005", "REC-006", "REC-007", "REC-008", "REC-009", "REC-010"];
    const created = await createRun({ ngoId: "NGO-001", recipientIds: ten, amountPerRecipient: "40" }, planner, d);
    const runId = created.ok ? created.plan.id : "";
    const adapter = createSimulatedPayoutAdapter();
    expect(await executeRun(runId, "due", planner, { store: d.store, adapter, now: d.now })).toEqual({ sent: 5, failed: 0, waiting: 5 });
    expect(await executeRun(runId, "all", planner, { store: d.store, adapter, now: d.now })).toEqual({ sent: 5, failed: 0, waiting: 0 });
  });

  it("records a failed send and a recipient who says the money did not arrive", async () => {
    const d = await deps();
    const created = await createRun(m3Request, planner, d);
    const runId = created.ok ? created.plan.id : "";
    const adapter = createSimulatedPayoutAdapter({ failRecipientIds: ["REC-002"] });
    expect(await executeRun(runId, "all", planner, { store: d.store, adapter, now: d.now })).toEqual({ sent: 2, failed: 1, waiting: 0 });
    expect((await d.store.getPayout(`${runId}-002`))?.state).toBe("failed");
    expect(await confirmPayout(`${runId}-001`, false, rec001, d)).toEqual({ ok: true, state: "failed" });
  });

  it("lets a named KYB approval unlock a pot (T2-S2c, T2-S2d)", async () => {
    const d = await deps();
    const request = { ngoId: "NGO-004", recipientIds: ["REC-001"], amountPerRecipient: "10" };
    expect(await createRun(request, planner, d)).toMatchObject({ ok: false, error: { code: "kyb_not_approved" } });
    expect(await approveNgo("NGO-004", "  ", planner, d)).toEqual({ ok: false, reason: "reviewer_missing" });
    expect(await approveNgo("NGO-004", "Test Reviewer", planner, d)).toEqual({ ok: true });
    expect((await d.store.kybDecision("NGO-004"))?.reviewerName).toBe("Test Reviewer");
    expect((await createRun(request, planner, d)).ok).toBe(true);
  });
});
