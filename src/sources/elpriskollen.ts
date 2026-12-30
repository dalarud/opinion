import { getJson, pool } from "./http";
import type { FoundOffer, OfferSource } from "./types";

const API = "https://www1.ei.se/elinservices/api/json/";
/** Ett postnummer per elområde. Ditt eget postnummer skickas aldrig. */
const ZIP: Record<string, string> = { SE1: "97231", SE2: "85230", SE3: "11122", SE4: "21119" };
/** Avtalstyper vi förstår. Mixpris och vintersäkring kan inte räknas säkert. */
const BINDING: Record<number, number> = { 1: 6, 2: 12, 4: 24, 5: 36, 9: 12, 10: 0, 19: 0, 27: 0 };
const FIXED = new Set([1, 2, 4, 5]);

type Hit = {
  AvtalId: number; ElLeverantorId: number; ElLeverantorNamn: string; AvtalBenamning: string; AvtalTypId: number;
  AvtalJamforPris: number; AvtalGeografiskBegransning: boolean; Rabattavtal: boolean; Privatkund: boolean;
};
export type Detail = {
  Benamning: string; Avtalstyp: number; AvtalsId: number; AvtalUrl: string; InfoOvrigt: string;
  ElLeverantor: { ElLeverantorId: number; ElLeverantorNamn: string; TillsynAktiv: boolean };
  Leveransvillkor: { Uppsagningstid: number; UppsagningstidEnhet: string; Information: string };
  Rabatt: { RabattOrekWh: number; RabattKronor: number; Information: string; RabattNyaKunder: boolean; Rabattavtal: boolean };
  JamforKostnader: {
    ArskostnadKrAr: number; Arsavgift: number; Engangsavgift: number; Spotpris: number; PaslagRorligt: number;
    FastElpris: number; RabattOrekWh: number; RabattAntalManader: number; TotaltExMoms: number;
  };
  Andrad: string;
};

const vat = (x: number) => x * 1.25;

export function noticeDays(n: number, unit: string): number {
  if (unit === "M") return n * 30;
  // Kalendermånad: löper ut först vid slutet av en hel månad.
  if (unit === "K") return n ? (n + 1) * 30 : 0;
  return n;
}

/** Översätter ett avtal. Ger null om uppgifterna inte går ihop. */
export function toOffer(d: Detail, zone: string, kwh: number, complaints: Set<number>): FoundOffer | null {
  const c = d.JamforKostnader;
  const type = d.Avtalstyp;
  if (!(type in BINDING)) return null;
  const fixed = FIXED.has(type);
  if (fixed && !(c.FastElpris > 0)) return null;
  // Kontroll: delarna ska ge samma pris som Ei själva visar.
  const parts = c.Spotpris + c.PaslagRorligt + c.FastElpris + c.Arsavgift - c.RabattOrekWh;
  if (Math.abs(parts - c.TotaltExMoms) > 0.5) return null;

  const months = c.RabattAntalManader;
  const discount = d.Rabatt.Rabattavtal && months > 0 && (d.Rabatt.RabattOrekWh > 0 || d.Rabatt.RabattKronor > 0);
  if (d.Rabatt.Rabattavtal && c.RabattOrekWh > 0 && !discount) return null;
  if (discount) {
    const share = Math.min(months, 12) / 12;
    const expected = d.Rabatt.RabattOrekWh * share + (d.Rabatt.RabattKronor / kwh) * 100;
    if (Math.abs(expected - c.RabattOrekWh) > 0.5) return null;
  }
  const feeOre = Math.round((vat(c.ArskostnadKrAr) * 100) / 12);
  const energy = Math.round(vat(fixed ? c.FastElpris : c.PaslagRorligt) * 1000);
  const named = !/obund/i.test(d.Benamning) && d.Benamning.match(/(\d+)\s*(mån|år)/i);
  const binding = BINDING[type] || (named ? Number(named[1]) * (named[2].toLowerCase() === "år" ? 12 : 1) : 0);
  const url = d.AvtalUrl?.trim();
  return {
    externalId: String(d.AvtalsId),
    category: "el",
    provider: d.ElLeverantor.ElLeverantorNamn.trim(),
    name: d.Benamning.trim(),
    zones: [zone],
    feeOre,
    campaignFeeOre: discount ? feeOre - Math.round((vat(d.Rabatt.RabattKronor) * 100) / months) : null,
    campaignMonths: discount ? months : null,
    energyType: fixed ? "fixed" : "spot",
    energyMilli: energy,
    campaignMilli: discount ? energy - Math.round(vat(d.Rabatt.RabattOrekWh) * 1000) : null,
    bindingMonths: binding,
    noticeDays: noticeDays(d.Leveransvillkor.Uppsagningstid, d.Leveransvillkor.UppsagningstidEnhet),
    newCustomersOnly: discount && d.Rabatt.RabattNyaKunder,
    startFeeOre: Math.round(vat(c.Engangsavgift) * 100),
    complaints: complaints.has(d.ElLeverantor.ElLeverantorId) || d.ElLeverantor.TillsynAktiv,
    terms: [d.Rabatt.Information, d.InfoOvrigt, d.Leveransvillkor.Information].map((x) => (x ?? "").replace(/<[^>]*>/g, " ").trim()).filter(Boolean).join(" ").slice(0, 1500),
    url: url ? (/^https?:/.test(url) ? url : "https://" + url) : "https://elpriskollen.se/",
  };
}

export const elpriskollen: OfferSource = {
  id: "elpriskollen",
  name: "Elpriskollen (Energimarknadsinspektionen)",
  homepage: "https://elpriskollen.se/",
  access: "Öppen JSON-tjänst som elpriskollen.se själv använder. Ingen inloggning, inget förbud i robots.txt. Det finns ingen dokumenterad API-licens, så tjänsten kan ändras.",
  checkedAt: "2026-12-30",
  async fetch({ zone, annualKwh }) {
    const q = `postNummer=${ZIP[zone]}&forbrukning=${annualKwh}`;
    const complaintList = await getJson<{ CompaniesWithComplaints: number[] }>(
      "https://elpriskollen.se/4.40191dd01841885579810dd/12.40191dd0184188557981115.json",
    ).catch(() => null);
    const complaints = new Set(complaintList?.CompaniesWithComplaints ?? []);
    const hits = (await getJson<Hit[]>(`${API}SokAvtal?${q}`)).filter(
      (h) => h.Privatkund && !h.AvtalGeografiskBegransning && h.AvtalTypId in BINDING,
    );
    hits.sort((a, b) => a.AvtalJamforPris - b.AvtalJamforPris);
    const spot = hits.filter((h) => !FIXED.has(h.AvtalTypId));
    const picked = new Map<number, Hit>();
    const take = (list: Hit[], n: number) => list.slice(0, n).forEach((h) => picked.set(h.AvtalId, h));
    take(spot.filter((h) => h.Rabattavtal), 30);
    take(spot.filter((h) => !h.Rabattavtal), 30);
    for (const type of FIXED) take(hits.filter((h) => h.AvtalTypId === type), 8);
    // Billigaste rörliga avtalet hos varje bolag, så att cashback kan vägas in.
    for (const id of new Set(spot.map((h) => h.ElLeverantorId))) take(spot.filter((h) => h.ElLeverantorId === id), 1);

    let skipped = 0;
    const offers = (
      await pool([...picked.values()], 4, async (h) => {
        const d = await getJson<Detail>(`${API}GetAvtalDisplay?avtalId=${h.AvtalId}&${q}&elLeverantorId=${h.ElLeverantorId}`).catch(() => null);
        const o = d && toOffer(d, zone, annualKwh, complaints);
        if (!o) skipped++;
        return o;
      })
    ).filter((o): o is FoundOffer => !!o);
    const notes = [`${hits.length} avtal i ${zone}, de ${picked.size} mest intressanta lästes i detalj.`];
    if (skipped) notes.push(`${skipped} avtal hoppades över eftersom prisuppgifterna inte gick ihop.`);
    if (!complaintList) notes.push("Klagomålslistan gick inte att läsa.");
    return { offers, cashback: [], notes };
  },
};
