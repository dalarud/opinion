import { MAX_AGE_DAYS } from "@/lib/plan";
import { requireLogin } from "@/lib/session";
export const metadata = { title: "Så räknar vi" };
export default async function About() {
  await requireLogin();
  return (
    <div className="space-y-6 [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5">
      <h1>Så räknar vi</h1>
      <p>Nettovärdet är vad det kostar att behålla dagens avtal, minus vad planen kostar under samma tid. Bonusar läggs till. Avgifter och din tid dras av.</p>
      <section><h2>Tre utfall</h2><ul>
        <li><strong>Lågt:</strong> ingen cashback, inga antagna kampanjer och det spotpris som är sämst för planen.</li>
        <li><strong>Troligt:</strong> spotprisets snitt de senaste två åren, och cashback gånger chansen att den godkänns.</li>
        <li><strong>Högt:</strong> all cashback godkänns, och spotpriset är det som är bäst för planen.</li></ul></section>
      <section><h2>Antaganden</h2><ul>
        <li>Efter kampanjen räknar vi alltid med ordinarie pris.</li>
        <li>Högst en cashback per köp, om inte villkoren uttryckligen tillåter fler.</li>
        <li>Vi räknar bara med cashback om avtalet behålls minst tre månader, eller längre om sajten brukar behöva det.</li>
        <li>Har du varit kund tidigare och karenstiden är okänd räknas du inte som ny kund.</li>
        <li>Ett erbjudande utan slutdatum antas finnas kvar i 45 dagar. Därefter räknar vi med ordinarie pris, och bara för rörlig el och mobil.</li>
        <li>Elen antas vara jämnt fördelad över dygnet. Värms huset med el används mer på vintern.</li>
        <li>Elnätsavgift och elskatt ingår inte. De ändras inte när du byter elbolag.</li>
        <li>Uppgifter som är äldre än {MAX_AGE_DAYS} dagar används inte.</li></ul></section>
      <section><h2>Pengar till oss</h2><p>Ingen av källorna ger provision. Skulle ett erbjudande göra det står det i planen. Ordningen styrs bara av vad du får över.</p></section>
      <section><h2>Dina uppgifter</h2><ul>
        <li>Uppgifterna ligger i appens databas. Den publicerade sidan kräver lösenord.</li>
        <li>Ur mejl och filer sparas bara pris, datum och villkor. Mejltexten och bilagorna sparas inte.</li>
        <li>Avtal tolkas med fasta regler. Ingen språkmodell läser din post eller räknar.</li>
        <li>Till källorna skickas bara ett standardpostnummer för ditt elområde och din årsförbrukning. Aldrig vem du är.</li>
        <li>Vi sparar aldrig BankID, lösenord, kortnummer eller personnummer.</li>
        <li>Du kan ladda ner eller radera allt under Inställningar.</li></ul></section>
      <section><h2>Vad appen inte gör</h2><p>Appen beställer inget, signerar inget och hanterar inga pengar. Den ger ingen kredit och ingen finansiell rådgivning.</p></section>
    </div>
  );
}
