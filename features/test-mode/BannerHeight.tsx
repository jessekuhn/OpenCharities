"use client";

import { useEffect } from "react";

/** Publishes the height of the test-mode bar, so the sticky sidebar and top bar sit right below it at any width. */
export function BannerHeight() {
  useEffect(() => {
    const bar = document.querySelector<HTMLElement>(".oc-testmode");
    if (!bar) return;
    const publish = () => document.documentElement.style.setProperty("--banner-height", `${bar.offsetHeight}px`);
    publish();
    const observer = new ResizeObserver(publish);
    observer.observe(bar);
    return () => observer.disconnect();
  }, []);
  return null;
}
