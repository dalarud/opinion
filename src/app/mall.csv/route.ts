import { CSV_COLUMNS } from "@/lib/input";
export function GET() {
  return new Response("\ufeff" + Object.keys(CSV_COLUMNS).join(";") + "\r\n", { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="erbjudanden-mall.csv"' } });
}
