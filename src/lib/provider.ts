/** Jämför leverantörsnamn som skrivs olika, t.ex. "E.ON " och "eon". */
export function providerKey(name: string): string {
  const s = name
    .toLowerCase()
    .replace(/[åä]/g, "a").replace(/ö/g, "o").replace(/é/g, "e")
    .replace(/\b(ab|aktiebolag|premium|elhandel|forsaljnings?|elforsaljning|energiforsaljning|elit|sverige)\b/g, " ")
    .replace(/[^a-z0-9]/g, "");
  return s || name.toLowerCase().trim();
}
