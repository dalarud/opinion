/**
 * Motorns datatyper. Alla belopp är heltal i öre, alla elpriser är heltal i
 * milliöre per kWh (1 öre = 1000 milliöre). Allt är inklusive moms.
 */
export type Source = {
  kind: "erbjudande" | "uppgift" | "spotpris" | "antagande";
  text: string;
  url?: string;
  /** Datum då uppgiften hämtades eller angavs, ÅÅÅÅ-MM-DD. */
  date?: string;
};

export type EnergyPrice =
  | { type: "spot"; markup: number }
  | { type: "fixed"; price: number };

export type Phase = {
  /** null = tills vidare. */
  months: number | null;
  feeOre: number;
  energy?: EnergyPrice;
  /** Tillfälligt kampanjpris. */
  campaign?: boolean;
};

export type ExitFee = { type: "fixed"; ore: number } | { type: "remaining" };

export type Cashback = {
  id: string;
  site: string;
  amountOre: number;
  /** Sannolikhet i promille att cashbacken godkänns. */
  permille: number;
  newCustomersOnly: boolean;
  minActiveMonths: number;
  /** Villkoren tillåter uttryckligen att den kombineras med andra. */
  stackable: boolean;
  oncePerMember: boolean;
  /** Betalas inte ut ihop med butikens egna rabatter. */
  excludesCampaign?: boolean;
  source: Source;
};

export type Category = "el" | "mobil";

export type Offer = {
  id: string;
  category: Category;
  provider: string;
  name: string;
  phases: Phase[];
  bindingMonths: number;
  noticeDays: number;
  newCustomersOnly: boolean;
  /** Månader efter avslutat avtal innan man räknas som ny kund. null = okänt. */
  quarantineMonths: number | null;
  validFrom?: string | null;
  /** Efter detta datum går erbjudandet inte att teckna alls. */
  validUntil?: string | null;
  /** Efter detta datum gäller bara ordinarie pris. */
  campaignUntil?: string | null;
  startFeeOre: number;
  exitFee: ExitFee | null;
  welcomeBonusOre: number;
  welcomeMinMonths: number;
  cashback: Cashback[];
  /** Surf i GB. null = obegränsad. */
  dataGb?: number | null;
  source: Source;
};

export type Holding = {
  id: string;
  provider: string;
  name: string;
  phases: Phase[];
  bindingMonthsLeft: number;
  noticeDays: number;
  exitFee: ExitFee | null;
  /** Cashback som går förlorad om avtalet lämnas före månaden. */
  pending?: { ore: number; months: number };
  source: Source;
};

/** En sak hushållet behöver: ett elavtal eller ett mobilabonnemang. */
export type Slot = {
  id: string;
  label: string;
  category: Category;
  current: Holding;
  minDataGb?: number | null;
  /** true = behöver obegränsad surf. */
  needsUnlimited?: boolean;
  allowedEnergy?: ("spot" | "fixed")[];
};

export type Mode = "MAXA" | "LAGOM" | "TRYGG";

export type SpotScenario = { low: number; mid: number; high: number };

export type EngineInput = {
  today: string;
  horizonMonths: number;
  mode: Mode;
  minGainOre: number;
  hourlyRateOre: number;
  minutesPerSwitch: number;
  maxBindingMonths: number;
  /** Räkna med att liknande kampanjer finns även längre fram. */
  campaignsRecur: boolean;
  slots: Slot[];
  offers: Offer[];
  history: { provider: string; endedAt: string }[];
  /** Bästa kortbonus per kategori, i hundradels procent. */
  cardBonus?: Partial<Record<Category, { name: string; bp: number }>>;
  /** Förbrukning i kWh, januari till december. */
  kwhByMonth: number[];
  /** Spotpris per kalendermånad inkl. moms, i milliöre per kWh. */
  spotByMonth: SpotScenario[];
  spotSource: Source;
  /** Vad som antas gälla när ett fast elpris löper ut. */
  afterFixed: { feeOre: number; markup: number; source: Source };
};

export type Line = {
  label: string;
  detail: string;
  low: number;
  likely: number;
  high: number;
  source: Source;
};

export type Outcome = { low: number; likely: number; high: number };

export type Step = {
  slotId: string;
  offerId: string;
  provider: string;
  name: string;
  fromProvider: string;
  orderDate: string;
  startDate: string;
  startMonth: number;
  variant: "kampanj" | "ordinarie" | "antagen kampanj";
  /** Byten längre fram bygger på dagens priser och måste kontrolleras då. */
  preliminary: boolean;
  bindingUntil: string | null;
  cashback: { id: string; site: string; amountOre: number; keepUntil: string | null }[];
  risks: string[];
};

export type SlotPlan = {
  slotId: string;
  label: string;
  category: Category;
  steps: Step[];
  net: Outcome;
  keepCost: Outcome;
  lines: Line[];
  explanation: string;
  rejected: { name: string; provider: string; net: Outcome } | null;
  excluded: { reason: string; count: number }[];
};

export type Plan = {
  today: string;
  horizonMonths: number;
  mode: Mode;
  net: Outcome;
  slots: SlotPlan[];
};
