"use client";

import type { MouseEvent, ReactNode } from "react";
import { useFormStatus } from "react-dom";

export interface SubmitButtonProps {
  children: ReactNode;
  /** What is happening while the server works, for example "Creating run". */
  pendingLabel: string;
  variant?: "primary" | "secondary";
  disabled?: boolean;
}

/**
 * Submit button with the brand's loading state: three pulsing dots, the same
 * 44px size, and aria-busy. A second click while the form is pending does
 * nothing, so a payout cannot be sent twice by double-clicking.
 */
export function SubmitButton({ children, pendingLabel, variant = "primary", disabled = false }: SubmitButtonProps) {
  const { pending } = useFormStatus();
  const onClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (pending) event.preventDefault();
  };
  return (
    <button
      type="submit"
      className="oc-btn"
      data-variant={variant}
      disabled={disabled}
      aria-busy={pending || undefined}
      onClick={onClick}
    >
      {pending ? (
        <>
          <span className="oc-dots" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
          <span>{pendingLabel}</span>
        </>
      ) : (
        children
      )}
    </button>
  );
}
