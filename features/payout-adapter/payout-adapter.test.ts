import { describe, expect, it } from "vitest";
import { canTransition, createSimulatedPayoutAdapter, isFinal, transition } from "./index";

const instruction = {
  reference: "PO-TEST-1",
  ngoId: "NGO-001",
  recipientId: "REC-001",
  cashOutChannel: "cash_pickup" as const,
  amountCents: 50_00,
};

describe("payout states", () => {
  it("allows the happy path and nothing that skips a step", () => {
    expect(canTransition("planned", "sent")).toBe(true);
    expect(canTransition("sent", "delivered")).toBe(true);
    expect(canTransition("delivered", "confirmed")).toBe(true);
    expect(canTransition("planned", "confirmed")).toBe(false);
    expect(canTransition("confirmed", "failed")).toBe(false);
    expect(() => transition("planned", "delivered")).toThrow(/cannot move/);
    expect(isFinal("confirmed")).toBe(true);
    expect(isFinal("sent")).toBe(false);
  });
});

describe("simulated payout adapter", () => {
  const fixedNow = () => new Date("2026-11-16T10:00:00Z");

  it("sends a valid payout and returns a rail reference", async () => {
    const result = await createSimulatedPayoutAdapter({ now: fixedNow }).send(instruction);
    expect(result).toEqual({
      reference: "PO-TEST-1",
      outcome: "sent",
      railReference: "SIM-PO-TEST-1",
      failureReason: null,
      at: "2026-11-16T10:00:00.000Z",
    });
  });

  it("fails the recipients it is told to fail, and zero amounts", async () => {
    const adapter = createSimulatedPayoutAdapter({ failRecipientIds: ["REC-001"], now: fixedNow });
    expect((await adapter.send(instruction)).outcome).toBe("failed");
    expect((await adapter.send({ ...instruction, recipientId: "REC-002", amountCents: 0 })).outcome).toBe("failed");
    expect((await adapter.send({ ...instruction, recipientId: "REC-002" })).outcome).toBe("sent");
  });
});
