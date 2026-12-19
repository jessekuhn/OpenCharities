import { useTranslations } from "next-intl";
import type { Block } from "./lists";

/** US-05: why a payout is stopped, one line per list, in plain language. */
export function BlockList({ blocks, testId }: { blocks: readonly Block[]; testId?: string }) {
  const t = useTranslations("Restrictions");
  return (
    <ul className="m-0 grid gap-1 pl-5 text-sm" data-testid={testId}>
      {blocks.map((b, i) => (
        <li key={i}>
          <strong>{t(`sources.${b.source}`)}</strong>
          {[b.category ? t(`categories.${b.category}`) : "", b.match].filter(Boolean).map((part) => ` · ${part}`)}
          {b.reason ? `: ${b.reason}` : ""}
        </li>
      ))}
    </ul>
  );
}
