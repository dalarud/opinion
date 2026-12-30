import { text as htmlText } from "@/sources/http";
import type { Mail } from "./parse";
import { pdfText } from "./pdf";

/** HTML-mejl: gör rader av block och celler, så att rubrik och värde går att para ihop. */
export const mailText = (html: string) => html
  .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " ").split(/<\/?(?:td|tr|p|div|h\d|li|br)\b[^>]*>/i).map(htmlText).filter(Boolean).join("\n");

export type RawMail = { id: string; from: string; subject: string; date: string; text: string; html?: string; files: { name: string; data: Uint8Array }[] };
export async function readMail({ html, ...m }: RawMail): Promise<Mail> {
  const files: Mail["files"] = [];
  for (const f of m.files) {
    const isPdf = f.data[0] === 0x25 && f.data[1] === 0x50;
    if (isPdf) files.push({ name: f.name, text: await pdfText(f.data).catch(() => "") });
  }
  // Vissa mejl har bara en platshållare som vanlig text.
  return { ...m, text: m.text.trim().length > 200 || !html ? m.text : mailText(html), files };
}
