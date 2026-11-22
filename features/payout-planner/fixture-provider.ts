import recipientsJson from "@/fixtures/aid-distribution/recipients.json";
import type { Recipient } from "@/lib/oc-api";
import type { RecipientProvider } from "./provider";

type FixtureRecipientRow = (typeof recipientsJson)[number];

/** fixtures use snake_case and `recipient_id`; the API uses camelCase and `id`. Map once, here. */
export function fromFixtureRecipient(row: FixtureRecipientRow): Recipient {
  return {
    id: row.recipient_id,
    name: row.name,
    region: row.region,
    cashOutChannel: row.cash_out_channel as Recipient["cashOutChannel"],
    phone: row.phone,
  };
}

const recipients: Recipient[] = recipientsJson.map(fromFixtureRecipient);

/** Reads fixtures/aid-distribution/recipients.json. Works offline, no key needed. */
export function createFixtureRecipientProvider(): RecipientProvider {
  return {
    source: "fixture",
    listAll() {
      return Promise.resolve([...recipients]);
    },
  };
}
