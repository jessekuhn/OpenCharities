"use client";

import { Banknote, CircleAlert, CircleCheck, Landmark, RotateCcw, Smartphone, Wallet, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { Button, Card } from "@/components/brand";
import { connectedProviders, enabledProvider, providersFor, type Connections } from "@/features/payment-settings/providers";
import { countryName } from "@/features/recipients/recipient";
import { Link } from "@/i18n/routing";
import { checkPath, clickStep, column, PATH_SEPARATOR, type EndPoint, type PathCheck, type RouteRecipient, type StepId } from "./route-plan";

export interface BuilderPayout {
  id: string;
  reference: string;
  name: string;
  recipient: RouteRecipient;
  path: StepId[];
}

const ENDS: { id: EndPoint; icon: LucideIcon }[] = [
  { id: "bank", icon: Landmark },
  { id: "mobile", icon: Smartphone },
  { id: "cash", icon: Banknote },
  { id: "wallet", icon: Wallet },
];

/**
 * Boxes for every step, in four columns. A line is built by clicking the boxes in order or by
 * dragging from one box to the next (`clickStep` says what a click changes).
 * Each change is checked at once against every chosen recipient (`checkPath`, the same check the
 * server runs on saving), and only a route that works for all of them can be saved.
 */
export function RouteBuilder({ payouts, connections, accounts, canConnect, connectFrom, save }: { payouts: BuilderPayout[]; connections: Connections; accounts: { id: string; name: string; balance: string }[]; canConnect: boolean; connectFrom: string; save: (formData: FormData) => Promise<void> }) {
  const t = useTranslations("RouteBuilder");
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set([payouts[0].id]));
  const [path, setPath] = useState<StepId[]>(payouts[0].path);
  const [lines, setLines] = useState<string[]>([]);
  const [drag, setDrag] = useState<{ from: StepId; x1: number; y1: number; x2: number; y2: number } | null>(null);
  const board = useRef<HTMLDivElement>(null);
  const dragged = useRef(false);

  const selected = payouts.filter((p) => chosen.has(p.id));
  const checks = new Map(selected.map((p) => [p.id, checkPath(path, p.recipient, connections)]));
  const invalid = [...checks.values()].filter((c) => c.status === "invalid").length;
  const status = selected.length === 0 ? "none" : invalid > 0 ? "invalid" : [...checks.values()].every((c) => c.status === "valid") ? "valid" : "incomplete";

  const reason = (check: PathCheck, r: RouteRecipient) =>
    check.status === "invalid" ? t(`reasons.${check.reason}`, { provider: enabledProvider(check.providerId ?? "")?.name ?? "", country: countryName(r.country) }) : "";

  /** A box's place on the board; on phones the columns are below each other. */
  const place = useCallback((step: StepId) => {
    const area = board.current;
    const box = area?.querySelector<HTMLElement>(`[data-step="${step}"]`);
    if (!area || !box) return null;
    const a = area.getBoundingClientRect();
    const b = box.getBoundingClientRect();
    return { left: b.left - a.left, right: b.right - a.left, middle: b.top - a.top + b.height / 2, stacked: getComputedStyle(area).gridTemplateColumns.split(" ").length === 1 };
  }, []);

  useEffect(() => {
    const draw = () => {
      const top = board.current?.querySelector<HTMLElement>('[data-step^="account"]');
      if (!top) return;
      const lane = (top.getBoundingClientRect().top - board.current!.getBoundingClientRect().top) - 14;
      setLines(
        path.slice(1).flatMap((step, i) => {
          const from = place(path[i]);
          const to = place(step);
          if (!from || !to) return [];
          // Phones: along the left edge. Wide: straight across the gap, or above the boxes when a column is skipped,
          // so a line never runs through a provider it does not use.
          if (from.stacked) return [`M${from.left},${from.middle} H6 V${to.middle} H${to.left}`];
          if (Math.abs(column(step) - column(path[i])) > 1) return [`M${from.right},${from.middle} H${from.right + 20} V${lane} H${to.left - 20} V${to.middle} H${to.left}`];
          return [curve(from.right, from.middle, to.left, to.middle)];
        }),
      );
    };
    draw();
    const observer = new ResizeObserver(draw);
    if (board.current) observer.observe(board.current);
    return () => observer.disconnect();
  }, [path, place]);

  const click = (step: StepId) => {
    if (dragged.current) {
      dragged.current = false;
      return;
    }
    setPath((now) => clickStep(now, step));
  };
  /** Connects two boxes: the line up to `from` is kept, everything after it is replaced. */
  const connect = (from: StepId, to: StepId) => setPath((now) => [...(now.includes(from) ? now.slice(0, now.indexOf(from) + 1) : [from]), to]);

  const pointer = (e: PointerEvent) => {
    const a = board.current!.getBoundingClientRect();
    return { x: e.clientX - a.left, y: e.clientY - a.top };
  };
  const down = (step: StepId) => (e: PointerEvent) => {
    if (e.button !== 0 || e.pointerType === "touch") return; // on touch screens dragging scrolls; there, tapping connects
    dragged.current = false;
    const from = place(step)!;
    setDrag({ from: step, x1: from.right, y1: from.middle, x2: from.right, y2: from.middle });
  };
  const move = (e: PointerEvent) => {
    if (!drag) return;
    const p = pointer(e);
    setDrag({ ...drag, x2: p.x, y2: p.y });
  };
  const up = (e: PointerEvent) => {
    if (!drag) return;
    const target = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-step]")?.dataset.step as StepId | undefined;
    if (target && target !== drag.from) {
      dragged.current = true;
      connect(drag.from, target);
      // The click that may follow belongs to the drag, not to a box.
      setTimeout(() => (dragged.current = false), 0);
    }
    setDrag(null);
  };

  const toggle = (p: BuilderPayout) => {
    const next = new Set(chosen);
    if (next.has(p.id)) next.delete(p.id);
    else {
      next.add(p.id);
      if (chosen.size === 0) setPath(p.path);
    }
    setChosen(next);
  };
  const names = (steps: readonly StepId[]) => steps.map(stepName).join(" → ");
  const stepName = (step: StepId) => {
    const [kind, id] = step.split(":");
    return kind === "account" ? (id ? (enabledProvider(id)?.name ?? id) : t(accounts.length > 1 ? "accountAutomatic" : "account")) : kind === "to" ? t(`ends.${id as EndPoint}`) : (enabledProvider(id)?.name ?? id);
  };

  const box = (step: StepId, label: string, detail?: string, Icon?: LucideIcon) => {
    const at = path.indexOf(step);
    return (
      <button key={step} type="button" data-step={step} data-on={at >= 0 || undefined} aria-pressed={at >= 0} className="oc-step" onClick={() => click(step)} onPointerDown={down(step)}>
        {Icon ? <Icon size={18} aria-hidden="true" /> : null}
        <span className="grid">
          <strong>{label}</strong>
          {detail ? <span className="oc-muted text-xs">{detail}</span> : null}
        </span>
        {at >= 0 ? <span className="oc-step-no">{at + 1}</span> : null}
      </button>
    );
  };
  const providerColumn = (role: "wallet" | "offramp") => {
    const connected = new Set(connectedProviders(connections, role).map((p) => p.id));
    return providersFor(role).map((p) => {
      const detail = role === "offramp" ? p.destinations!.map((d) => t(`ends.${d}`)).join(", ") : p.roles.length > 1 ? t("alsoOfframp") : undefined;
      return connected.has(p.id) ? (
        box(`${role}:${p.id}`, p.name, detail)
      ) : (
        <div key={p.id} className="oc-step" data-off="true" data-testid={`off-${role}-${p.id}`}>
          <span className="grid">
            <strong>{p.name}</strong>
            <span className="text-xs">{detail ? `${detail} · ${t("notConnected")}` : t("notConnected")}</span>
          </span>
          {canConnect ? (
            <Link href={{ pathname: `/settings/payments/connect/${p.id}`, query: { from: connectFrom } }} className="text-sm" aria-label={t("connectNamed", { provider: p.name })}>
              {t("connect")}
            </Link>
          ) : null}
        </div>
      );
    });
  };

  return (
    <form action={save} className="grid gap-6">
      <input type="hidden" name="path" value={path.join(PATH_SEPARATOR)} />
      <Card accent="blue" className="grid gap-3" data-testid="builder-recipients">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2>{t("recipientsTitle")}</h2>
          <button type="button" className="oc-link-button text-sm" onClick={() => setChosen(chosen.size === payouts.length ? new Set() : new Set(payouts.map((p) => p.id)))}>
            {chosen.size === payouts.length ? t("selectNone") : t("selectAll")}
          </button>
        </div>
        <p className="m-0 text-sm">{t("recipientsText")}</p>
        <ul className="m-0 grid list-none gap-2 p-0">
          {payouts.map((p) => {
            const check = checks.get(p.id);
            return (
              <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-1" data-testid={`builder-${p.reference}`}>
                <label className="oc-choice">
                  <input type="checkbox" name="payoutId" value={p.id} checked={chosen.has(p.id)} onChange={() => toggle(p)} />
                  <span>
                    {p.name} <span className="oc-muted text-sm">· {p.reference} · {countryName(p.recipient.country)}</span>
                  </span>
                </label>
                <span className="oc-muted text-sm">{p.path.length > 1 ? t("now", { steps: names(p.path) }) : t("noRoute")}</span>
                {check?.status === "valid" ? (
                  <span className="oc-badge" data-tone="success">
                    <CircleCheck size={16} aria-hidden="true" /> {t("works")}
                  </span>
                ) : check?.status === "invalid" ? (
                  <span className="oc-badge" data-tone="risk">
                    <CircleAlert size={16} aria-hidden="true" /> {reason(check, p.recipient)}
                  </span>
                ) : null}
              </li>
            );
          })}
        </ul>
      </Card>

      <Card className="grid gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2>{t("boardTitle")}</h2>
          <button type="button" className="oc-link-button text-sm" onClick={() => setPath(["account"])}>
            <RotateCcw size={14} aria-hidden="true" className="inline" /> {t("startOver")}
          </button>
        </div>
        <p className="m-0 text-sm">{t("boardText")}</p>
        <div ref={board} className="oc-board" data-status={status} data-testid="route-board" onPointerMove={move} onPointerUp={up} onPointerLeave={() => setDrag(null)}>
          <svg className="oc-board-lines" aria-hidden="true">
            {lines.map((d) => (
              <path key={d} d={d} />
            ))}
            {drag ? <path d={`M${drag.x1},${drag.y1} L${drag.x2},${drag.y2}`} data-draft="true" /> : null}
          </svg>
          <fieldset>
            <legend>{t("columns.account")}</legend>
            {accounts.length > 1 ? (
              <>
                {box("account", t("accountAutomatic"), t("accountAutomaticText"), Landmark)}
                {accounts.map((a) => box(`account:${a.id}`, a.name, t("accountBalance", { balance: a.balance }), Landmark))}
              </>
            ) : (
              box("account", t("account"), accounts[0]?.name ?? t("notConnected"), Landmark)
            )}
          </fieldset>
          <fieldset>
            <legend>{t("columns.wallet")}</legend>
            {providerColumn("wallet")}
          </fieldset>
          <fieldset>
            <legend>{t("columns.offramp")}</legend>
            {providerColumn("offramp")}
          </fieldset>
          <fieldset>
            <legend>{t("columns.end")}</legend>
            {ENDS.map((e) => box(`to:${e.id}`, t(`ends.${e.id}`), undefined, e.icon))}
          </fieldset>
        </div>
        <p role="status" aria-live="polite" className="oc-alert m-0" data-tone={status === "valid" ? "success" : status === "invalid" ? undefined : "info"} data-testid="route-status">
          {status === "valid" ? <CircleCheck size={20} aria-hidden="true" className="oc-alert-icon" /> : status === "invalid" ? <CircleAlert size={20} aria-hidden="true" className="oc-alert-icon" /> : null}
          <span>
            <strong>{path.length > 0 ? names(path) : t("empty")}</strong>
            <br />
            {status === "invalid"
              ? selected.length === 1
                ? reason(checks.get(selected[0].id)!, selected[0].recipient)
                : t("invalidForSome", { count: invalid, total: selected.length })
              : t(`status.${status}`, { count: selected.length })}
          </span>
        </p>
        <div>
          <Button type="submit" disabled={status !== "valid"}>
            {t("save", { count: selected.length })}
          </Button>
        </div>
      </Card>
    </form>
  );
}

function curve(x1: number, y1: number, x2: number, y2: number): string {
  const bend = Math.max(20, Math.abs(x2 - x1) / 2);
  return `M${x1},${y1} C${x1 + bend},${y1} ${x2 - bend},${y2} ${x2},${y2}`;
}
