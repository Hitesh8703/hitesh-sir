import "./card-chip.css";
import type { CardClass } from "@/lib/cards/art";

/** Small class label. Plain markup: it brings none of the identity card's code with it. */
export function CardChip({ cls }: { cls: CardClass }) {
  const name = cls.toUpperCase();
  return (
    <span className={`hsc-chip hsc-chip-${cls}`} title={`${name} identity card`}>
      <i aria-hidden="true" />
      {name}
    </span>
  );
}
