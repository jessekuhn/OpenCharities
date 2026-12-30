"use client";

import { Upload } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

/**
 * File picker that looks like a button and speaks the app's language. The browser's own
 * control shows its text in the browser's language ("Datei auswählen"), so it is hidden
 * visually; it still takes the keyboard focus, the label and the "required" check.
 */
export function FileInput({ id, name, label, accept, required, hint, hideLabel }: { id: string; name: string; label: string; accept: string; required?: boolean; hint?: string; hideLabel?: boolean }) {
  const t = useTranslations("FileInput");
  const input = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState("");

  // React resets a form after its action ran; the shown name must go with the file.
  useEffect(() => {
    const form = input.current?.form;
    const clear = () => setFileName("");
    form?.addEventListener("reset", clear);
    return () => form?.removeEventListener("reset", clear);
  }, []);

  return (
    <div className="oc-field">
      <label htmlFor={id} className={hideLabel ? "sr-only" : undefined}>
        {label}
      </label>
      <div className="oc-file">
        <input
          ref={input}
          id={id}
          name={name}
          type="file"
          accept={accept}
          required={required}
          aria-describedby={hint ? `${id}-hint` : undefined}
          className="oc-file-input"
          onChange={(e) => setFileName(e.target.files?.[0]?.name ?? "")}
        />
        <span className="oc-file-button" aria-hidden="true">
          <Upload size={18} />
          {fileName ? t("change") : t("choose")}
        </span>
        <span className="oc-file-name" data-testid={`${id}-name`} aria-live="polite">
          {fileName || t("none")}
        </span>
      </div>
      {hint ? (
        <span id={`${id}-hint`} className="oc-hint">
          {hint}
        </span>
      ) : null}
    </div>
  );
}
