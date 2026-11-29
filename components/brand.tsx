import Image from "next/image";
import Link from "next/link";
export function Brand({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="brand" aria-label="Moxie Learn home">
      <Image src="/icon.png" width={32} height={32} alt="" />
      <span>
        Moxie <i>Learn</i>
      </span>
    </Link>
  );
}
export function Plate({
  variant = "spiraea",
  priority = false,
}: {
  variant?: "spiraea" | "rhodomenia" | "sargassum";
  priority?: boolean;
}) {
  const names = {
    spiraea: "Spiraea aruncus",
    rhodomenia: "Rhodomenia polycarpa",
    sargassum: "Sargassum bacciferum",
  };
  return (
    <figure className={"specimen " + variant}>
      <Image
        src={"/plates/" + variant + ".webp"}
        alt={"Cyanotype impression of " + names[variant] + " by Anna Atkins"}
        fill
        sizes="(max-width: 720px) 92vw, 48vw"
        unoptimized
        priority={priority}
      />
      <i className="fiducial f1" aria-hidden />
      <i className="fiducial f2" aria-hidden />
      <figcaption>
        <em>{names[variant]}</em>
        <span>Anna Atkins · Cyanotype</span>
      </figcaption>
    </figure>
  );
}
