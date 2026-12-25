/** Money is stored in lakh. 1 crore = 100 lakh. */
export function money(lakh: number): string {
  if (lakh >= 100) {
    const cr = lakh / 100;
    return `₹${cr % 1 === 0 ? cr.toFixed(0) : cr.toFixed(2)} Cr`;
  }
  return `₹${lakh} L`;
}

/** Split for display type where the unit is set smaller: { value: "12.25", unit: "Cr" }. */
export function moneyParts(lakh: number): { value: string; unit: "Cr" | "L" } {
  if (lakh >= 100) {
    const cr = lakh / 100;
    return { value: cr % 1 === 0 ? cr.toFixed(0) : cr.toFixed(2), unit: "Cr" };
  }
  return { value: String(lakh), unit: "L" };
}

/** The way an auctioneer says it: "twelve crore twenty-five" → "12 crore 25 lakh". */
export function spokenMoney(lakh: number): string {
  const cr = Math.floor(lakh / 100);
  const l = lakh % 100;
  if (!cr) return `${l} lakh`;
  return l ? `${cr} crore ${l} lakh` : `${cr} crore`;
}

export function overs(balls: number): string {
  return `${Math.floor(balls / 6)}.${balls % 6}`;
}

export function signed(n: number, digits = 3): string {
  return `${n >= 0 ? "+" : "−"}${Math.abs(n).toFixed(digits)}`;
}

export function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`;
}

export function ageOn(dob: string, on: Date): number {
  const b = new Date(dob);
  let a = on.getUTCFullYear() - b.getUTCFullYear();
  if (on.getUTCMonth() < b.getUTCMonth() || (on.getUTCMonth() === b.getUTCMonth() && on.getUTCDate() < b.getUTCDate())) a--;
  return a;
}
