"use client";
import { useCallback, useSyncExternalStore } from "react";

/** Text som sparas på enheten. Fungerar i minnet om webbläsaren nekar lagring. */
const minne = new Map<string, string | null>();
const lyssnare = new Set<() => void>();

function las(nyckel: string): string | null {
  if (!minne.has(nyckel)) {
    let v: string | null = null;
    try { v = localStorage.getItem(nyckel); } catch {}
    minne.set(nyckel, v);
  }
  return minne.get(nyckel) ?? null;
}

export function spara(nyckel: string, varde: string | null) {
  minne.set(nyckel, varde);
  try {
    if (varde === null) localStorage.removeItem(nyckel);
    else localStorage.setItem(nyckel, varde);
  } catch {}
  lyssnare.forEach((f) => f());
}

function prenumerera(f: () => void) {
  const annanFlik = () => { minne.clear(); f(); };
  lyssnare.add(f);
  window.addEventListener("storage", annanFlik);
  return () => { lyssnare.delete(f); window.removeEventListener("storage", annanFlik); };
}

/** undefined = vi vet inte än (servern), null = inget sparat. */
export function useLagrat(nyckel: string): string | null | undefined {
  return useSyncExternalStore<string | null | undefined>(prenumerera, useCallback(() => las(nyckel), [nyckel]), () => undefined);
}
