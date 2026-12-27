import { Handshake } from "lucide-react";

export function BrandLogo({ inverse = false }: { inverse?: boolean }) {
  return <span className={`flex items-center gap-2 text-2xl font-extrabold tracking-tight ${inverse ? "text-white" : "text-[#181935]"}`}>
    <Handshake size={32} strokeWidth={2.5} className={inverse ? "text-amber-300" : "text-[#483bd4]"} />
    <span>Kaam<span className={inverse ? "text-amber-300" : "text-[#483bd4]"}>Mitra</span></span>
  </span>;
}
