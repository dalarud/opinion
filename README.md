# Avtalsagenten

En app för den egna ekonomin. Den hämtar dina el- och mobilavtal ur mejlen, jämför dem med marknaden varje dygn och visar vilken kombination av avtal, kampanjer, cashback och kortbonus som ger mest över på 12 till 24 månader. Priserna är riktiga.

## Publicera på Netlify

Appen körs med Netlifys egen databas. Migreringarna i `netlify/database/migrations` läggs på vid publicering, och `netlify/functions/sync.mts` hämtar priser varje timme om något är äldre än 20 timmar.

1. Sätt miljövariabeln `APP_PASSWORD` till ett långt lösenord. Utan det svarar appen bara 503.
2. Kör `npx netlify deploy --build --prod`.
3. Logga in, svara på fyra frågor och följ sidan Hämta avtal.

Byter du `APP_PASSWORD` måste du publicera igen. Då loggas alla enheter ut.

## Kör på egen dator

```
docker compose up
```

Öppna http://localhost:3000. Där behövs inget lösenord, eftersom bara den egna datorn når appen.

## Så hämtas avtalen

- **Gmail:** sidan Hämta avtal skapar ett skript till Google Apps Script i ditt eget konto. Det läser bara mejl från el- och mobilbolag och Refunder, en gång om dagen, och lämnar in dem med en egen nyckel. Det mejlar dig när det finns ett bättre avtal eller något att göra.
- **Fil eller text:** ladda upp en PDF eller klistra in ett mejl.

Avtalen tolkas med fasta regler i `src/import/parse.ts`. Bara pris, datum och villkor sparas. Det som inte står i avtalet, till exempel elpåslaget, hämtas från bolagets egna priser och märks med det.

Vill du hellre ha mejl från egen server fyller du i `SMTP_URL` och `MAIL_TO`.

## Källor

| Källa | Ger | Åtkomst |
|---|---|---|
| Elpriskollen (Energimarknadsinspektionen) | Elavtal | Öppen tjänst utan dokumenterad licens. Kan ändras |
| elprisetjustnu.se | Spotpriser | Öppet API, fritt att använda |
| Hallon, Comviq, Tele2, Telia, Telenor, Fello, Chilimobil | Mobilabonnemang | Öppna prissidor, tillåtet i robots.txt |
| Refunder | Cashback | Öppna sidor, tillåtet i robots.txt |

Tre visar inte priser som går att läsa säkert och Vimla tillåter inte läsning. Lägg in dem för hand eller med CSV på sidan Priser och källor.

En ny källa läggs till genom att uppfylla `OfferSource` i `src/sources/types.ts` och skrivas in i `src/sources/index.ts`. Robots.txt kontrolleras vid varje hämtning.

## Så är koden uppdelad

- `src/engine`: ren uträkning utan databas, nät eller språkmodell.
- `src/sources`: läser källorna.
- `src/import`: läser avtal ur mejl och PDF, och skapar Gmail-skriptet.
- `src/lib`: bygger underlag, plan, påminnelser, brev och inloggning.
- `src/app`: sidorna.

## Utveckla och testa

Kräver Node 22 och PostgreSQL 16.

```
cp .env.example .env
npm install
npm run db:deploy
npm run dev
npm test
npm run test:e2e
```

`test:e2e` tömmer databasen i `TEST_DATABASE_URL`, som standard `avtal_test`. Påhittade priser finns bara i testerna.

## Mer

- Appens antaganden står på sidan Så räknar vi (`/om`).
- [Tillståndsfrågor före bolån, försäkring och kontokoppling](docs/tillstand.md)
