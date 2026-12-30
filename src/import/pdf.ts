import { getDocumentProxy } from "unpdf";

type Item = { str: string; transform: number[]; width: number; height: number };

/** Text rad för rad som på papperet. Värdet hamnar då bredvid sin rubrik, även i tabeller. */
export async function pdfText(data: Uint8Array): Promise<string> {
  const pdf = await getDocumentProxy(new Uint8Array(data), { verbosity: 0 });
  const lines: string[] = [];
  for (let n = 1; n <= Math.min(pdf.numPages, 6); n++) {
    const content = await (await pdf.getPage(n)).getTextContent();
    const items = (content.items as Item[]).filter((i) => i.str?.trim()).sort((a, b) => b.transform[5] - a.transform[5] || a.transform[4] - b.transform[4]);
    let row: Item[] = [];
    const flush = () => {
      row.sort((a, b) => a.transform[4] - b.transform[4]);
      let out = "", end = 0;
      for (const i of row) {
        const x = i.transform[4], gap = x - end;
        out += (out && gap > 12 ? "  " : out && gap > 1 && !out.endsWith(" ") && !i.str.startsWith(" ") ? " " : "") + i.str;
        end = x + i.width;
      }
      if (out.trim()) lines.push(out.trim());
      row = [];
    };
    for (const i of items) {
      if (row.length && Math.abs(row[0].transform[5] - i.transform[5]) > 2.5) flush();
      row.push(i);
    }
    flush();
  }
  return lines.join("\n");
}
