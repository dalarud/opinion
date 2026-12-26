import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { RattadKupong } from "@/components/RattadKupong";
import { Villsvar } from "@/components/Villsvar";
import { hamtaKupong } from "@/lib/hamta";

type Props = { params: Promise<{ nyckel: string }> };

const tolka = (nyckel: string) => /^(\d{4})-(\d{1,2})$/.exec(nyckel)?.slice(1).map(Number) as [number, number] | undefined;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const n = tolka((await params).nyckel);
  return { title: n ? `Vecka ${n[1]}` : "Kupong" };
}

export default async function Kupongsida({ params }: Props) {
  const n = tolka((await params).nyckel);
  const kupong = n && (await hamtaKupong(...n));
  if (!kupong) notFound();
  if (!kupong.vy.rattad) redirect("/");
  return (
    <div className="mx-auto max-w-[680px]">
      <RattadKupong kupong={kupong.vy} exempel={kupong.exempel} rubrik="h1" />
      <Villsvar kupong={kupong.vy} />
    </div>
  );
}
