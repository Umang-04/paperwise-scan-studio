import { useEffect } from "react";

import { useLibrary } from "@/lib/store";

/** Loads the persisted library from IndexedDB once, on the client. */
export function useLibraryHydration(): boolean {
  const hydrated = useLibrary((s) => s.hydrated);
  const hydrate = useLibrary((s) => s.hydrate);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  return hydrated;
}
