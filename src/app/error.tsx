"use client";
export default function ErrorPage({ reset }: { reset: () => void }) { return <><h1>Något gick fel</h1><p className="my-3">Sidan kunde inte visas. Kontrollera att databasen är igång och försök igen.</p><button className="btn" onClick={reset}>Försök igen</button></>; }
