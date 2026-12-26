# Folkfacit

Svensk webbapp där folk tippar nästa vecka och får facit. Hela beskrivningen finns i `SPEC.md`; läs den innan du bygger något nytt. Ägaren är inte programmerare: förklara kort på vanlig svenska, välj själv i tekniska frågor och fråga bara om det som påverkar användaren, kostnaden eller lagen.

Bygg i etapperna i `SPEC.md` avsnitt 11 och stanna efter varje etapp. **Klart: etapp 1.**

## Får aldrig brytas (avsnitt 2)
- Inga pengar, insatser eller priser. Inga ord eller former som liknar spelbolagens ("stryktips", "-tipset").
- Påstå aldrig att svaren gäller hela svenska folket. Vid varje resultat: `Så svarade {antal} deltagare. Alla får vara med, så det är inte ett mått på hela svenska folket.` Säg inte opinionsundersökning.
- Fråga aldrig om partisympati eller hur någon tänker rösta. Lika regler för alla partier.
- Facitregeln är låst efter publicering (triggers i databasen). Rättelser av facit syns öppet med datum.
- En människa godkänner allt. AI får föreslå men aldrig publicera.
- Inga frågor om enskildas död, sjukdom, brott eller privatliv, privatpersoner, självmord, antal offer, sådant deltagare kan påverka eller redaktörens arbetsgivare.
- Hitta aldrig på siffror, citat eller användare. Testdata märks `Testdata` i gränssnittet.

## Personuppgifter (avsnitt 7)
- Vill-svar sparas aldrig per person, bara som +1 i `vill_raknare`, i samma transaktion som inlämningen. Varje inlämning skriver om alla kupongens räknare, så att databasens interna nummer inte avslöjar valet. Ändra inte det.
- Inga tidpunkter i `deltagare`, `inlamningar`, `tror_svar` eller `vill_raknare`.
- Logga aldrig innehållet i en inlämning. Databasfel innehåller svaren, så logga inte felobjektet. Ingen databaslogger.
- Vill visas först vid 100 svar, korstabellen när varje grupp har minst 30.
- Inga IP-adresser, spårare, annonser eller externa typsnitt. Åldersgräns 13 år.

## Teknik (avsnitt 8)
- Next.js App Router, strikt TypeScript, Tailwind, Drizzle. PGlite lokalt, Postgres i EU i drift.
- Next.js kan skilja sig från det du minns: läs `node_modules/next/dist/docs/` först.
- `npm install && npm run dev` ska alltid räcka, utan konton eller nycklar.
- Servern avgör tiden: använd `nu()` i `src/lib/miljo.ts`, aldrig `new Date()` direkt. All tid är `Europe/Stockholm`.
- Servern kontrollerar låsning, giltiga val och dubbletter. Nycklar bara i miljövariabler.
- Publicera inget och skapa inga konton utan att fråga.
- WCAG 2.2 AA, tangentbord och skärmläsare. Information bärs aldrig bara av färg.
- Blå = du, gul = folket, röd = facit. Aldrig till något annat. Rätt markeras med R, inte bock.
- Ändra `src/db/schema.ts`, kör sedan `npm run db:generate`. Ändra aldrig en gammal migrering.

## Delning (avsnitt 9)
- Bilder 1200 × 630. Kupongbilden avslöjar inte svaren. Frågebilder visar avståndet mellan vill och tror, antal deltagare och `Självvalda deltagare`.

## Före varje leverans
`npm test`, `npm run typecheck`, `npm run lint`, `npm run build`. Titta själv på sidorna i 390 och 1280 px.
