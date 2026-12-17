"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { renewInviteAction } from "./actions";
import { INITIAL_RENEW_STATE } from "./state";

/** A pending invitation's link is shown only once; this makes a new one (the old one stops working). */
export function RenewInvite({ memberId }: { memberId: string }) {
  const t = useTranslations("Team");
  const [state, formAction, pending] = useActionState(renewInviteAction.bind(null, memberId), INITIAL_RENEW_STATE);
  return (
    <div className="grid gap-1">
      <form action={formAction}>
        <button type="submit" className="oc-link-button text-sm" disabled={pending}>
          {t("newLink")}
        </button>
      </form>
      {state.status === "renewed" ? (
        <a href={state.link} className="text-sm" data-testid="renewed-link">
          {state.link}
        </a>
      ) : null}
    </div>
  );
}
