/**
 * Gör en tunn mittlinje till ett pennstreck med tryck: fylligt i kurvorna,
 * smalt där pennan rör sig fort och lättar från pappret.
 */
type P = { x: number; y: number };

function punkter(d: string): P[] {
  const tal = d.match(/-?\d+(\.\d+)?/g)!.map(Number);
  const steg = d.match(/[MCL]/g)!;
  const ut: P[] = [];
  let i = 0;
  let nu: P = { x: 0, y: 0 };
  for (const [s, kommando] of steg.entries()) {
    // Ett C kan följas av flera kurvor. Ta alla tal fram till nästa kommando.
    const slut = steg.slice(s + 1).length ? undefined : tal.length;
    if (kommando === "C") {
      const [a, b, c] = [0, 2, 4].map((o) => ({ x: tal[i + o]!, y: tal[i + o + 1]! })) as [P, P, P];
      i += 6;
      for (let t = 1; t <= 14; t++) {
        const u = t / 14;
        const v = 1 - u;
        const k = [v * v * v, 3 * v * v * u, 3 * v * u * u, u * u * u] as const;
        ut.push({ x: k[0] * nu.x + k[1] * a.x + k[2] * b.x + k[3] * c.x, y: k[0] * nu.y + k[1] * a.y + k[2] * b.y + k[3] * c.y });
      }
      nu = c;
    } else {
      const p = { x: tal[i]!, y: tal[i + 1]! };
      i += 2;
      if (kommando === "L") for (let t = 1; t <= 8; t++) ut.push({ x: nu.x + ((p.x - nu.x) * t) / 8, y: nu.y + ((p.y - nu.y) * t) / 8 });
      else ut.push(p);
      nu = p;
    }
    if (slut !== undefined) break;
  }
  return ut;
}

const n = (x: number) => String(Math.round(x * 100) / 100);

/** Mitten på varje sida blir en mjuk kurva genom hörnpunkterna. */
function mjuk(p: P[]): string {
  let d = "";
  for (let i = 1; i < p.length - 1; i++) {
    const a = p[i]!;
    const b = p[i + 1]!;
    d += `Q${n(a.x)} ${n(a.y)} ${n((a.x + b.x) / 2)} ${n((a.y + b.y) / 2)}`;
  }
  const sist = p[p.length - 1]!;
  return `${d}L${n(sist.x)} ${n(sist.y)}`;
}

export function pennstreck(d: string, bredd: number): string {
  const p = punkter(d);
  const v: P[] = [];
  const h: P[] = [];
  p.forEach((q, i) => {
    const fore = p[Math.max(0, i - 1)]!;
    const efter = p[Math.min(p.length - 1, i + 1)]!;
    const dx = efter.x - fore.x;
    const dy = efter.y - fore.y;
    const l = Math.hypot(dx, dy) || 1;
    const t = i / (p.length - 1);
    // Ansättning, tryck nedåt och en utsläng där pennan lyfter.
    const ansats = Math.min(1, 0.62 + t * 5);
    const lyft = Math.min(1, 0.3 + (1 - t) * 3.4);
    const nedat = 1 + 0.2 * (dy / l);
    const darr = 1 + 0.07 * Math.sin(i * 1.9 + p.length);
    const w = (bredd / 2) * ansats * lyft * nedat * darr;
    v.push({ x: q.x - (dy / l) * w, y: q.y + (dx / l) * w });
    h.push({ x: q.x + (dy / l) * w, y: q.y - (dx / l) * w });
  });
  h.reverse();
  const r = n((bredd / 2) * 0.62);
  return `M${n(v[0]!.x)} ${n(v[0]!.y)}${mjuk(v)}L${n(h[0]!.x)} ${n(h[0]!.y)}${mjuk(h)}A${r} ${r} 0 0 1 ${n(v[0]!.x)} ${n(v[0]!.y)}Z`;
}
