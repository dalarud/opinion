import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { RattadKupong } from "@/components/RattadKupong";
import { Villsvar } from "@/components/Villsvar";
import { tolkaNyckel } from "@/lib/kupong";
import { hamtaKupong } from "@/lib/hamta";

type Props = { params: Promise<{ nyckel: string }>; searchParams: Promise<{ r?: string | string[] }> };

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { nyckel } = await params;
  const n = tolkaNyckel(nyckel);
  if (!n) return { title: "Kupong" };
  const { r } = await searchParams;
  const monster = typeof r === "string" && /^[ROS]{1,13}$/.test(r) ? `?r=${r}` : "";
  const bild = { url: `/api/bild/kupong/${n[0]}-${n[1]}${monster}`, width: 1200, height: 630, alt: `Så gick det vecka ${n[1]}` };
  return { title: `Vecka ${n[1]}`, openGraph: { title: `Folkfacit vecka ${n[1]}`, images: [bild] }, twitter: { card: "summary_large_image", images: [bild] } };
}

export default async function Kupongsida({ params }: Props) {
  const n = tolkaNyckel((await params).nyckel);
  const kupong = n && (await hamtaKupong(...n));
  if (!kupong) notFound();
  if (!kupong.vy.rattad) redirect("/");
  return (
    <div className="spalt">
      <RattadKupong kupong={kupong.vy} exempel={kupong.exempel} />
      <Villsvar kupong={kupong.vy} />
    </div>
  );
}
