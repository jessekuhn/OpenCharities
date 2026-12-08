import { describe, expect, it } from "vitest";
import en from "@/messages/en.json";

/** British spellings that should read the American way in the UI (the module ships in American English). */
const BRITISH = /\b(colours?|organis\w*|behaviours?|cancelled|cancelling|licence|centres?|favour\w*|programmes?|authoris\w*|recognis\w*|analys(e|ed|ing)|catalogues?|labelled|modelled|travell\w*|enrol\w*|fulfil|judgement|whilst|amongst|grey|e-mail)\b/i;

function strings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (value && typeof value === "object") return Object.values(value).flatMap(strings);
  return [];
}

describe("messages", () => {
  it("are written in American English", () => {
    expect(strings(en).filter((text) => BRITISH.test(text))).toEqual([]);
  });
});
