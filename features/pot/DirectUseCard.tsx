import { getTranslations } from "next-intl/server";
import { Button, Card, Input } from "@/components/brand";
import { recordDirectUseAction } from "./direct-use-actions";
import { DIRECT_USE_CATEGORIES } from "./ledger";

/** US-25: record money the fundraiser spent itself, with an optional receipt. */
export async function DirectUseCard({ locale, today }: { locale: string; today: string }) {
  const t = await getTranslations({ locale, namespace: "Pot.direct" });
  return (
    <Card accent="lavender" className="grid content-start gap-3" data-testid="direct-use">
      <h2>{t("title")}</h2>
      <p className="m-0 text-sm">{t("text")}</p>
      <form action={recordDirectUseAction} className="grid gap-3">
        <Input id="du-amount" name="amount" required inputMode="decimal" label={t("amount")} />
        <Input id="du-date" name="usedOn" type="date" required max={today} defaultValue={today} label={t("usedOn")} />
        <label htmlFor="du-category" className="grid gap-1 text-sm font-semibold">
          {t("category")}
          <select id="du-category" name="category" required defaultValue="" className="oc-input font-normal">
            <option value="" disabled>
              –
            </option>
            {DIRECT_USE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {t(`categories.${c}`)}
              </option>
            ))}
          </select>
        </label>
        <Input id="du-note" name="note" maxLength={200} label={t("note")} hint={t("noteHint")} />
        <label htmlFor="du-receipt" className="grid gap-1 text-sm font-semibold">
          {t("receipt")}
          <input id="du-receipt" name="receipt" type="file" accept="application/pdf,image/jpeg,image/png" className="font-normal" />
          <span className="oc-muted font-normal">{t("receiptHint")}</span>
        </label>
        <div>
          <Button type="submit">{t("submit")}</Button>
        </div>
      </form>
    </Card>
  );
}
