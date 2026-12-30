export type FoundOffer = {
  externalId: string;
  category: "el" | "mobil";
  provider: string;
  name: string;
  zones?: string[];
  feeOre: number;
  campaignFeeOre?: number | null;
  campaignMonths?: number | null;
  energyType?: "spot" | "fixed" | null;
  energyMilli?: number | null;
  campaignMilli?: number | null;
  bindingMonths: number;
  noticeDays: number;
  newCustomersOnly: boolean;
  campaignUntil?: string | null;
  startFeeOre?: number;
  dataGb?: number | null;
  complaints?: boolean;
  terms: string;
  url: string;
};

export type FoundCashback = {
  externalId: string;
  site: string;
  provider: string;
  category: "el" | "mobil";
  amountOre: number;
  newCustomersOnly: boolean;
  minActiveMonths: number;
  excludesCampaign: boolean;
  approvalDays: number | null;
  claimDays: number | null;
  terms: string;
  url: string;
};

export type SourceContext = {
  zone: string;
  annualKwh: number;
  today: string;
  /** Leverantörer som redan finns i databasen, för att hitta rätt cashback. */
  providers: { name: string; category: "el" | "mobil" }[];
};

export type SourceResult = { offers: FoundOffer[]; cashback: FoundCashback[]; notes: string[] };

/** Varje källa är en fristående adapter och kan bytas ut. */
export type OfferSource = {
  id: string;
  name: string;
  homepage: string;
  /** Vad vi kontrollerade innan adaptern byggdes. */
  access: string;
  checkedAt: string;
  fetch(ctx: SourceContext): Promise<SourceResult>;
};
