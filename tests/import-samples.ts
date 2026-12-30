/** Påhittade avtal i samma form som bolagens riktiga mejl. Inga riktiga personer, nummer eller beställningar. */
export const mail = (o: { id?: string; from?: string; subject?: string; date?: string; text?: string; files?: { name: string; text: string }[] }) =>
  ({ id: "x", from: "", subject: "", date: "2026-10-17T08:00:00Z", text: "", files: [], ...o });

export const EON = `Ditt elavtal
Avtalsform: Rörligt pris Vi levererar elen till:
Avtalsperiod: Tillsvidare
Avtalsstart: 2026-11-22
Ditt pris: 124,33 öre/kWh *
Månadsavgift: 69 kr/mån
Kampanjrabatt: 414,00 kr**
** 69,00 kr/mån i 6 månader.
Uppsägningstid:
Avtalet gäller med en ömsesidig
uppsägningstid om 30 dagar
E.ON Energilösningar AB`;
export const MOLNDAL = `Mölndal Energi. Bekräftelse på ditt nya elavtal.
Avtalsalternativ:  Rörligt månadspris - Fossilfritt
Leveransperiod:  2026-07-01  -  obundet
Uppsägningstid:  1 månad
Medelspotpris:  2026-07-01 - obundet  70,10 öre/kWh  56,08 öre/kWh
Rörlig kostnad:  2026-07-01 - obundet  8,56 öre/kWh  6,85 öre/kWh
Fasta påslag:  2026-07-01 - obundet  7,50 öre/kWh  6,00 öre/kWh
Fast månadsavgift:  2026-07-01 - obundet  49,00 kr/mån  39,20 kr/mån
Rabatt påslag:  2026-07-01 - 2027-06-30  -6,25 öre/kWh  -5,00 öre/kWh
Rabatt månadsavgift:  2026-07-01 - 2027-06-30  -49,00 kr/mån  -39,20 kr/mån`;
export const FORTUM = `Här kommer en sammanställning av ditt elavtal som tecknades 2026-02-15.
Namn  Månadsavgift
Rörligt Månadspris  69,00 kr
Medelspotpris: 108,45 öre/kWh
Fasta påslag: 3,90 öre/kWh
Rörliga kostnader: 5,28 öre/kWh
Elcertifikat: 0,00 öre/kWh
Moms: 29,41 öre/kWh
Bindningstid: Ingen bindningstid
Startdatum: Avtalet startar så snart som möjligt
Rabatt Månadsavgift 100% i 12 mån  \u221269,00 kr
Fortum Markets AB`;
export const GRID = `Bekräftelse val av elleverantör
Gäller följande anläggning fr.o.m. 2026-11-29:
Anläggnings id 735 000 000 000 000 000
Din elleverantör: E.ON Energilösningar AB`;
export const WATCH = `Abonnemang Barnklocka  kundservice@hallon.se
Avtalssammanfattning
Tjänster
• Abonnemang Barnklocka
— Surfmängd 0,4 GB  per kalendermånad inom Sverige
Pris
• Abonnemang Barnklocka  -  49 kr/mån
Löptid, förlängning och uppsägning
• Tillsvidareavtal som kan sägas upp närsomhelst till upphörande nästkommande månadsskifte.
• Datum: 2026-03-01  , Referens: or-00000000-1111`;
export const COMVIQ = `Ordernummer CQP0000001
Mobilabonnemang 16 GB 50 GB 070-000 00 00
Pris/mån 249 kr/mån 329 kr/mån
Bindningstid 24 mån
Telefon
Pris mån 1-36 Därefter
486 kr/mån 299 kr/mån`;
export const refunder = (shop: string, amount: string) => `| Butik |\n| ${shop} |\n\n| |\n| Cashback |\n| ${amount} kr |`;
