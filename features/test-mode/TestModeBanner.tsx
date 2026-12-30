import { Ban, FlaskConical } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import { BannerHeight } from "./BannerHeight";
import { getBuildInfo, getRefusedLiveKeyNames } from "@/lib/config";

/**
 * US-18: the test-mode marker on every screen of the app (rendered by the locale
 * layout, above both the starter frame and the cockpit). If a live key was found
 * in the environment at startup, the refusal is shown here too, on every screen,
 * until the key is removed.
 */
export async function TestModeBanner({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: "TestMode" });
  const refused = getRefusedLiveKeyNames();
  const format = await getFormatter({ locale });
  const build = getBuildInfo();
  const builtAt = build.time ? format.dateTime(new Date(build.time), { dateStyle: "medium", timeStyle: "short" }) : "–";

  return (
    <div className="oc-testmode" data-testid="test-mode-banner">
      <BannerHeight />
      <p role="status" className="oc-testmode-bar m-0">
        <span className="oc-badge" data-tone="warning">
          <FlaskConical size={16} aria-hidden="true" />
          {t("badge")}
        </span>
        <span>{t("text")}</span>
        <span className="oc-testmode-version" title={t("versionLabel")} data-testid="build-version">
          {t("version", { version: build.version, story: build.story || "–", commit: build.commit || "–", time: builtAt })}
        </span>
      </p>
      {refused.length > 0 ? (
        <div role="alert" className="oc-alert oc-testmode-refusal">
          <Ban size={20} aria-hidden="true" className="oc-alert-icon" />
          <div className="grid gap-1">
            <strong>{t("refusedTitle")}</strong>
            <span>{t("refusedText", { names: refused.join(", ") })}</span>
          </div>
        </div>
      ) : null}
    </div>
  );
}
