# Folkfacit

Tippa nästa vecka, säg vad du vill ska hända och se på söndag hur det gick.

## Prova på din dator

1. Installera Node.js version 22 eller senare från nodejs.org.
2. Öppna ett terminalfönster i den här mappen.
3. Skriv `npm install` och sedan `npm run dev`.
4. Öppna http://localhost:3000 i webbläsaren.

Sajten startar i testläge med påhittade svar. Klockan står på söndag 10 januari 2027 kl. 20.30, så att vecka 2 är öppen och vecka 1 är rättad.

- **Börja om från början** längst ner på sidan tar bort din inlämning så att du kan prova igen.
- `npm run borja-om` tömmer hela testdatabasen. Stoppa sajten först med Ctrl + C.

## Redaktionen

Gå till http://localhost:3000/redaktion. På din egen dator är lösenordet `testa-redaktionen`. I drift sätter du ett eget i miljövariabeln `REDAKTION_LOSENORD`, minst 16 tecken. Utan det är redaktionen stängd. Byter du lösenord loggas alla ut.

I drift ska miljövariabeln `SAJT_URL` innehålla sajtens adress, så att delningsbilderna får rätt länk.

Reglerna finns i `CLAUDE.md` och hela beskrivningen i `SPEC.md`.
