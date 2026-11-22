import batchesJson from "@/fixtures/aid-distribution/disbursement_batches.json";
import { getDataSource } from "@/lib/config";
import { getOcApi, type OcApiClient, type PayoutBatch } from "@/lib/oc-api";

/** The payout batch history the platform already holds. */
export interface PayoutBatchProvider {
  readonly source: "fixture" | "api";
  listAll(): Promise<PayoutBatch[]>;
}

type FixtureBatchRow = (typeof batchesJson)[number];

/** fixtures use snake_case and `batch_id`; the API uses camelCase and `id`. Map once, here. */
export function fromFixtureBatch(row: FixtureBatchRow): PayoutBatch {
  return {
    id: row.batch_id,
    ngoId: row.ngo_id,
    plannedDate: row.planned_date,
    numPayouts: row.num_payouts,
    totalEur: row.total_eur,
    cashOutChannel: row.cash_out_channel as PayoutBatch["cashOutChannel"],
    status: row.status as PayoutBatch["status"],
  };
}

export function createFixtureBatchProvider(): PayoutBatchProvider {
  const batches = batchesJson.map(fromFixtureBatch);
  return { source: "fixture", listAll: () => Promise.resolve([...batches]) };
}

export function createApiBatchProvider(api: OcApiClient): PayoutBatchProvider {
  return {
    source: "api",
    async listAll() {
      const all: PayoutBatch[] = [];
      let cursor: string | undefined;
      for (let page = 0; page < 20; page++) {
        const res = await api.payoutBatches.list({ limit: 100, cursor });
        all.push(...res.data);
        if (!res.meta.nextCursor) break;
        cursor = res.meta.nextCursor;
      }
      return all;
    },
  };
}

/** Picks the source from OC_DATA_SOURCE (fixture by default). */
export function getBatchProvider(): PayoutBatchProvider {
  return getDataSource() === "api" ? createApiBatchProvider(getOcApi()) : createFixtureBatchProvider();
}
