import type { CSSProperties } from "react";
import "./accolade-rarity.css";
import { PRIMARY_TYPE_STYLE, RARITY_STYLE, type AccoladeTag, type PrimaryType, type Rarity } from "@/lib/accolades/types";

/** The original accolade artwork inside the metal frame of its current rarity. */
export function RarityMedal({
  src,
  alt,
  size,
  rarity,
  dim = false,
  lazy = true,
}: {
  src: string;
  alt: string;
  size: number;
  rarity: Rarity;
  dim?: boolean;
  lazy?: boolean;
}) {
  return (
    <span
      className={`acc-medal acc-medal-${rarity}`}
      data-dim={dim ? "true" : undefined}
      style={{ "--s": `${size}px` } as CSSProperties}
      title={RARITY_STYLE[rarity].label}
    >
      {size >= 120 && (rarity === "mythical" || rarity === "one_of_a_kind") && <span className="acc-light" aria-hidden="true" />}
      {/* eslint-disable-next-line @next/next/no-img-element -- small local artwork; next/image adds nothing here */}
      <img src={src} alt={alt} width={size} height={size} loading={lazy ? "lazy" : undefined} decoding="async" />
    </span>
  );
}

export function RarityPill({ rarity, className = "" }: { rarity: Rarity; className?: string }) {
  return <span className={`${RARITY_STYLE[rarity].pill} ${className}`}>{RARITY_STYLE[rarity].label}</span>;
}

/** Primary type chip followed by the classification tags (compact, quieter than rarity). */
export function TypeAndTags({ primaryType, tags, onDark = false }: { primaryType: PrimaryType; tags: AccoladeTag[]; onDark?: boolean }) {
  return (
    <span className={`inline-flex flex-wrap items-center justify-center gap-1.5 ${onDark ? "acc-on-dark" : ""}`}>
      <span className={`acc-type acc-type-${primaryType}`} title={PRIMARY_TYPE_STYLE[primaryType].hint}>
        {PRIMARY_TYPE_STYLE[primaryType].label}
      </span>
      {tags.map((t) => (
        <span key={t.id} className="acc-tag" title={t.description}>
          {t.label}
        </span>
      ))}
    </span>
  );
}
