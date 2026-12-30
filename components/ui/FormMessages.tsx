"use client";

import { useTranslations } from "next-intl";
import { useEffect } from "react";

type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

/**
 * Browsers word their "please fill in this field" bubbles in the browser's language.
 * This gives every form in the app the same messages, in the app's language.
 */
export function FormMessages() {
  const t = useTranslations("FormMessages");
  useEffect(() => {
    const onInvalid = (event: Event) => {
      const field = event.target as Field;
      if (field.validity.customError) return;
      const v = field.validity;
      const key = v.valueMissing
        ? field.type === "file" ? "file" : field.type === "checkbox" || field.type === "radio" || field instanceof HTMLSelectElement ? "choose" : "missing"
        : v.typeMismatch && field.type === "email" ? "email" : v.tooShort ? "tooShort" : "invalid";
      field.setCustomValidity(t(key, { count: "minLength" in field ? field.minLength : 0 }));
    };
    // The message is removed as soon as the field changes, so the next check starts fresh.
    const onChange = (event: Event) => (event.target as Partial<Field>).setCustomValidity?.("");
    document.addEventListener("invalid", onInvalid, true);
    document.addEventListener("input", onChange, true);
    document.addEventListener("change", onChange, true);
    return () => {
      document.removeEventListener("invalid", onInvalid, true);
      document.removeEventListener("input", onChange, true);
      document.removeEventListener("change", onChange, true);
    };
  }, [t]);
  return null;
}
