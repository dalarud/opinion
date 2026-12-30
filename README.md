# Avtalsagenten

En app för den egna ekonomin. Den hittar den kombination av el- och mobilavtal, kampanjer, cashback och kortbonus som ger mest över på 12 till 24 månader. Priserna är riktiga och hämtas en gång per dygn.

## Starta

```
docker compose up
```

Öppna http://localhost:3000. Fyll i dina avtal. Första hämtningen tar ungefär en halv minut.

Appen nås bara från den egna datorn. Vill du nå den från mobilen behövs en säker väg in, till exempel Tailscale med HTTPS. Sätt då också `APP_PASSWORD` i `.env`.

### Mejl när något händer

Kopiera `.env.example` till `.env` och fyll i `SMTP_URL` och `MAIL_TO`. Du får mejl när en klart bättre plan hittas och när en frist närmar sig.

## Källor

| Källa | Ger | Åtkomst |
|---|---|---|
| Elpriskollen (Energimarknadsinspektionen) | Elavtal | Öppen tjänst utan dokumenterad licens. Kan ändras |
| elprisetjustnu.se | Spotpriser | Öppet API, fritt att använda |
| Hallon, Comviq, Tele2, Telia | Mobilabonnemang | Öppna prissidor, tillåtet i robots.txt |
| Refunder | Cashback | Öppna sidor, tillåtet i robots.txt |

Telenor, Halebop, Fello, Tre och Vimla hämtas inte. Lägg in dem för hand eller med CSV på sidan Data.

En ny källa läggs till genom att uppfylla `OfferSource` i `src/sources/types.ts` och skrivas in i `src/sources/index.ts`. Robots.txt kontrolleras vid varje hämtning.

## Så är koden uppdelad

- `src/engine`: ren uträkning utan databas, nät eller språkmodell.
- `src/sources`: läser källorna.
- `src/lib`: bygger underlag, plan, påminnelser, mejl och import.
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
