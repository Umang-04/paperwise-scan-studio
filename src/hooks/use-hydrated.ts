import { useEffect, useState } from "react";

/** True only after client hydration — safe gate for browser-only rendering. */
export function useHydrated(): boolean {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  return hydrated;
}
