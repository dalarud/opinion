"use client";

export function Testrad({ klocka }: { klocka: string }) {
  async function borjaOm() {
    const res = await fetch("/api/deltagare", { method: "DELETE" }).catch(() => null);
    if (!res?.ok) return;
    const tema = localStorage.getItem("tema");
    localStorage.clear();
    if (tema) localStorage.setItem("tema", tema);
    window.scrollTo(0, 0);
    window.location.reload();
  }
  return (
    <aside className="testrad" aria-label="Testläge">
      <p><strong>Testläge.</strong> Klockan står på {klocka}. Alla andras svar är påhittade.</p>
      <button type="button" className="textknapp" onClick={borjaOm}>Börja om från början</button>
    </aside>
  );
}
