"use client";

import { Ban, CircleCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Button, Input } from "@/components/brand";
import { savePaymentConfigAction } from "./actions";
import { PAYOUT_NETWORKS, isLiveNetwork, type PayoutNetwork } from "./check";
import { INITIAL_SAVE_STATE } from "./state";

/**
 * US-18: the form where someone may try to make the payment configuration live.
 * It starts from the saved network; the mode always starts at test.
 */
export function PaymentConfigForm({ savedNetwork }: { savedNetwork: PayoutNetwork }) {
  const t = useTranslations("PaymentSettings");
  const [state, formAction, pending] = useActionState(savePaymentConfigAction, INITIAL_SAVE_STATE);

  return (
    <form action={formAction} className="grid gap-6">
      <fieldset className="m-0 grid gap-1 border-0 p-0">
        <legend className="mb-1 text-sm font-semibold">{t("modeLegend")}</legend>
        <label className="oc-choice">
          <input type="radio" name="mode" value="test" defaultChecked />
          {t("modeTestOption")}
        </label>
        <label className="oc-choice">
          <input type="radio" name="mode" value="live" />
          {t("modeLiveOption")}
        </label>
      </fieldset>

      <div className="oc-field">
        <label htmlFor="pc-network">{t("networkLabel")}</label>
        <select id="pc-network" name="network" className="oc-input" defaultValue={savedNetwork} aria-describedby="pc-network-hint">
          {PAYOUT_NETWORKS.map((network) => (
            <option key={network} value={network}>
              {t(`networks.${network}`)}
              {isLiveNetwork(network) ? ` (${t("liveSuffix")})` : ""}
            </option>
          ))}
        </select>
        <span id="pc-network-hint" className="oc-hint">
          {t("networkHint")}
        </span>
      </div>

      <Input
        id="pc-key"
        name="key"
        type="password"
        autoComplete="off"
        spellCheck={false}
        label={t("keyLabel")}
        hint={t("keyHint")}
      />

      <div>
        <Button type="submit" disabled={pending} aria-busy={pending || undefined}>
          {pending ? t("saving") : t("save")}
        </Button>
      </div>

      {state.status === "refused" ? (
        <div role="alert" className="oc-alert" data-testid="config-refused">
          <Ban size={20} aria-hidden="true" className="oc-alert-icon" />
          <div className="grid gap-2">
            <strong>{state.live ? t("refusedLiveTitle") : t("invalidTitle")}</strong>
            <ul className="m-0 grid gap-1 pl-5">
              {state.refusals.map((refusal) => (
                <li key={refusal}>{t(`refusals.${refusal}`)}</li>
              ))}
            </ul>
            <span>{t("nothingSaved")}</span>
          </div>
        </div>
      ) : null}

      {state.status === "saved" ? (
        <div role="status" className="oc-alert" data-tone="success" data-testid="config-saved">
          <CircleCheck size={20} aria-hidden="true" className="oc-alert-icon" />
          <div className="grid gap-1">
            <strong>{t("savedTitle")}</strong>
            <span>
              {t("savedText", { network: t(`networks.${state.network}`), key: state.keyHint ?? t("keyNone") })}
            </span>
          </div>
        </div>
      ) : null}
    </form>
  );
}
