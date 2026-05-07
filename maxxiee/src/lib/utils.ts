import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const isIframe: boolean = window.self !== window.top;

/**
 * Generate a UUID using the browser crypto API with a fallback.
 */
export function generateUUID(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return (
    Math.random().toString(36).substring(2, 11) +
    Date.now().toString(36)
  );
}

/**
 * Generic SWR/fetch helper used by artifact components.
 */
export const fetcher = async (url: string) => {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Fetch error ${res.status}`);
  }
  return res.json();
};
