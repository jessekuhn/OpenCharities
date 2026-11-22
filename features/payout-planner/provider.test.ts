import { describe, expect, it } from "vitest";
import { createOcApiClient } from "@/lib/oc-api";
import { createApiRecipientProvider } from "./api-provider";
import { createFixtureRecipientProvider } from "./fixture-provider";

describe("RecipientProvider implementations", () => {
  it("fixture provider returns API-shaped (camelCase, id) recipients", async () => {
    const all = await createFixtureRecipientProvider().listAll();
    expect(all).toHaveLength(50);
    expect(Object.keys(all[0]!).sort()).toEqual(["cashOutChannel", "id", "name", "phone", "region"]);
    const channels = new Set(all.slice(0, 10).map((r) => r.cashOutChannel));
    expect(channels).toEqual(new Set(["cash_pickup", "bank_transfer", "voucher", "mobile_money"]));
  });

  it("api provider follows the cursor until the last page", async () => {
    const calls: string[] = [];
    const fetchImpl: typeof fetch = (input) => {
      const url = input instanceof Request ? input.url : String(input);
      calls.push(url);
      const second = url.includes("cursor=2");
      const body = {
        data: [{ id: second ? "REC-002" : "REC-001", name: "x", region: "r", cashOutChannel: "voucher", phone: "p" }],
        meta: { requestId: "r", simulated: false, nextCursor: second ? null : "2" },
      };
      return Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));
    };
    const p = createApiRecipientProvider(createOcApiClient({ baseUrl: "https://example.test", groupKey: "k", fetch: fetchImpl }));
    expect((await p.listAll()).map((r) => r.id)).toEqual(["REC-001", "REC-002"]);
    expect(calls).toHaveLength(2);
  });
});
