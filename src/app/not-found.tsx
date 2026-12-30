import Link from "next/link";
export default function NotFound() { return <><h1>Sidan finns inte</h1><p className="mt-3">Planen kan ha ändrats sedan du öppnade länken. <Link href="/" className="text-brand underline">Visa den aktuella planen</Link></p></>; }
