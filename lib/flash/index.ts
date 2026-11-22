import { cookies } from "next/headers";

/** Cookie that carries one toast across the redirect that ends a server action. */
export const FLASH_COOKIE = "group05_flash";

export type FlashTone = "success" | "error" | "info";

export interface Flash {
  tone: FlashTone;
  message: string;
}

/**
 * Queues a toast for the next page view. Call it in a server action before
 * redirecting. The cookie is readable by the page on purpose (it holds only the
 * message text) and lives for one minute at most.
 */
export async function setFlash(flash: Flash): Promise<void> {
  // Next.js URL-encodes cookie values itself; the Toaster decodes once.
  (await cookies()).set(FLASH_COOKIE, JSON.stringify(flash), {
    httpOnly: false,
    sameSite: "lax",
    path: "/",
    maxAge: 60,
  });
}
