export type Val = "1" | "X" | "2";
export const VALORDNING: readonly Val[] = ["1", "X", "2"];

/** Ett facit är antingen ett rätt svar eller en struken rad. */
export type Utfall = { struken: true } | { struken: false; ratt: Val };
export type Antal = Partial<Record<Val, number>>;
export type Poang = { ratt: number; av: number };

/** Antal rätt. Strukna och ännu oavgjorda rader räknas bort. */
export function raknaPoang(svar: Map<number, Val>, facit: Map<number, Utfall>): Poang {
  let ratt = 0;
  let av = 0;
  for (const [fraga, utfall] of facit) {
    if (utfall.struken) continue;
    av++;
    if (svar.get(fraga) === utfall.ratt) ratt++;
  }
  return { ratt, av };
}

const summa = (a: Antal) => VALORDNING.reduce((s, v) => s + (a[v] ?? 0), 0);

/** Majoritetens svar. Vid exakt lika vinner det val som står först på raden. */
export function folketsVal(antal: Antal): Val | null {
  let bast: Val | null = null;
  for (const v of VALORDNING) {
    const n = antal[v] ?? 0;
    if (n > 0 && (bast === null || n > (antal[bast] ?? 0))) bast = v;
  }
  return bast;
}

/** Rätt svar som färre än 20 % valde. */
export function modigtRatt(svar: Val | undefined, utfall: Utfall | undefined, antal: Antal): boolean {
  if (!svar || !utfall || utfall.struken || svar !== utfall.ratt) return false;
  const total = summa(antal);
  return total > 0 && (antal[svar] ?? 0) * 5 < total;
}

/** Hela procent som alltid blir 100 tillsammans. */
export function procent(antal: number[]): number[] {
  const total = antal.reduce((a, b) => a + b, 0);
  if (total === 0) return antal.map(() => 0);
  const exakt = antal.map((n) => (n * 100) / total);
  const ut = exakt.map(Math.floor);
  const kvar = 100 - ut.reduce((a, b) => a + b, 0);
  exakt
    .map((e, i) => ({ i, rest: e - Math.floor(e) }))
    .sort((a, b) => b.rest - a.rest || a.i - b.i)
    .slice(0, kvar)
    .forEach(({ i }) => ut[i]!++);
  return ut;
}

/** En rättad kupong som text: R = rätt, O = fel, S = struken. Avslöjar inte kryssen. */
export function tillMonster(svar: (Val | null)[], facit: Utfall[]): string {
  return facit.map((f, i) => (f.struken ? "S" : svar[i] === f.ratt ? "R" : "O")).join("");
}

/** Läser ett mönster från en länk. Null om det inte kan höra till kupongen. */
export function franMonster(monster: string, facit: Utfall[]): Poang | null {
  if (monster.length !== facit.length || !/^[ROS]+$/.test(monster)) return null;
  if (facit.some((f, i) => f.struken !== (monster[i] === "S"))) return null;
  return { ratt: [...monster].filter((t) => t === "R").length, av: facit.filter((f) => !f.struken).length };
}

export function omdome({ ratt, av }: Poang): string {
  if (av > 0 && ratt === av) return "Alla rätt. Har du en tidsmaskin?";
  if (ratt <= 4) return "Veckan ville inte som du.";
  if (ratt <= 9) return "Godkänt.";
  return "Du har koll.";
}
