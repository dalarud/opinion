import Link from "next/link";
import { InteAn } from "@/components/InteAn";

export default function Saknas() {
  return <InteAn rubrik="Sidan finns inte"><p><Link href="/">Till kupongen</Link></p></InteAn>;
}
