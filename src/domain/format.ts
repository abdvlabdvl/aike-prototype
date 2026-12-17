/** 1500 -> "₦1,500" (figures grouped by hand so every browser shows the same). */
export function formatNaira(amount: number): string {
  return `₦${groupThousands(amount)}`;
}

/** Plain-text form for SMS, which cannot always show ₦: "NGN 1,500". */
export function formatNairaPlain(amount: number): string {
  return `NGN ${groupThousands(amount)}`;
}

export function groupThousands(n: number): string {
  const s = Math.round(Math.abs(n)).toString();
  const grouped = s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return n < 0 ? `-${grouped}` : grouped;
}

export function waLink(text: string): string {
  // No phone number in the link, so sample data can never message a real person.
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
