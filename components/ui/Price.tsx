import { moneyParts } from "@/lib/format";
import { cx } from "./cx";

/** ₹12.25 Cr with the unit set smaller. */
export function Price({ lakh, className, unitClassName }: { lakh: number; className?: string; unitClassName?: string }) {
  const { value, unit } = moneyParts(lakh);
  return (
    <span className={cx("whitespace-nowrap", className)}>
      ₹{value}
      <span className={cx("ml-[0.18em] text-[0.62em]", unitClassName)}>{unit}</span>
    </span>
  );
}
