# Folkfacit

Svensk webbapp där folk tippar nästa vecka och får facit. Hela beskrivningen finns i `SPEC.md`; läs den innan du bygger något nytt. Ägaren är inte programmerare: förklara kort på vanlig svenska, välj själv i tekniska frågor och fråga bara om det som påverkar användaren, kostnaden eller lagen.

Bygg i etapperna i `SPEC.md` avsnitt 11 och stanna efter varje etapp. **Klart: etapp 1, och etapp 2 inklusive den publika löftessidan (flyttad från etapp 4 på ägarens begäran). Etapp 4 är också klar, byggd före etapp 3. Näst på tur: etapp 3 (ligor).**

## Syfte (ägarens förtydligande, går före SPEC.md avsnitt 5)
Folkfacit ska skapa öppenhet om vad makthavare lovar och vad som pågår hos myndigheter. Folk är med i spelet och påminns om vad som stämde och vad som inte gjorde det. Känslan ska vara ett opinionsinstitut, inte en skola. Resultaten får ändå aldrig kallas opinionsundersökning eller beskrivas som representativa.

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

## Redaktionen
- Varje sida och varje åtgärd under `/redaktion` börjar med `kravRedaktor()`. Reglerna ligger i `src/lib/redaktion.ts`, inte i sidorna.
- Allt som publiceras, rättas eller ändras i facit skrivs i `redaktionslogg`, aldrig något om deltagare. Loggen och `rattelser` går bara att lägga till i (triggers).
- Ett ändrat utfall kräver en rättelse med skäl. Inloggningens sluttid använder riktig tid, inte `nu()`.

## Teknik (avsnitt 8)
- Next.js App Router, strikt TypeScript, Tailwind, Drizzle. PGlite lokalt, Postgres i EU i drift.
- Next.js kan skilja sig från det du minns: läs `node_modules/next/dist/docs/` först.
- `npm install && npm run dev` ska alltid räcka, utan konton eller nycklar.
- Servern avgör tiden: använd `nu()` i `src/lib/miljo.ts`, aldrig `new Date()` direkt. All tid är `Europe/Stockholm`.
- Servern kontrollerar låsning, giltiga val och dubbletter. Nycklar bara i miljövariabler.
- Publicera inget och skapa inga konton utan att fråga.
- WCAG 2.2 AA, tangentbord och skärmläsare. Information bärs aldrig bara av färg.
- Formen: ett institut som granskar, med pennan som accent. Inga ord som "prov" i gränssnittet och inget rutpapper. Inga svarta ramar eller lådor. Under hela sidan ligger stora oskarpa penndrag i grågrönt (`Bakgrund.tsx`) som ska skymta genom ett halvgenomskinligt ark och frostade lister (`.frost`), aldrig kritvitt. Marginalen är dimman bredvid arket, med nummer och ämne. En rad fakta under rubriken, källa och datum synliga på varje rad, folkets staplar med mätskala, gul affischyta för vad folk vill och helblå list när allt är ifyllt. 1/X/2 står alltid i samma tre spalter. Pennstreck ritas med `src/lib/penna.ts`. Inga skuggor eller ikoner.
- Blå = du, gul = folket, röd = facit. Aldrig till något annat. Rätt markeras med R, inte bock.
- Ändra `src/db/schema.ts`, kör sedan `npm run db:generate`. Ändra aldrig en gammal migrering.

## Delning (avsnitt 9)
- Bilder 1200 × 630. Kupongbilden avslöjar inte svaren. Frågebilder visar avståndet mellan vill och tror, antal deltagare och `Självvalda deltagare`.

## Före varje leverans
`npm test`, `npm run typecheck`, `npm run lint`, `npm run build`. Titta själv på sidorna i 390 och 1280 px.
