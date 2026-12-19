export const ROLE_LABELS: Record<string, string> = {
  designer: "Designer",
  design_lead: "Design lead",
  brand_manager: "Brand manager",
  regulatory: "Regulatory",
  quality: "Quality",
  print_vendor: "Print vendor",
};

export const duration = (seconds: number | null | undefined): string => {
  if (seconds == null) return "";
  const m = Math.round(seconds / 60);
  if (m < 1) return "under a minute";
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ${m % 60 ? `${m % 60}m` : ""}`.trim();
  const d = Math.floor(h / 24);
  return `${d}d ${h % 24 ? `${h % 24}h` : ""}`.trim();
};

export const dateTime = (iso: string): string => {
  return new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
};

export const initials = (name: string): string => {
  return name.split(" ").map((p) => p[0]).join("").slice(0, 2).toUpperCase();
};

const PROBLEM_LABELS: Record<string, string> = {
  PRODUCT_NAME_MISMATCH: "Product name wrong",
  PRODUCT_NOT_IDENTIFIED: "Product not recognised",
  NET_QUANTITY_MISSING: "Net quantity missing",
  NET_QUANTITY_MISMATCH: "Net quantity wrong",
  NET_QUANTITY_WRONG_UNIT: "Net quantity in wrong unit",
  NET_QUANTITY_TEXT_TOO_SMALL: "Net quantity printed too small",
  MRP_MISSING: "MRP missing",
  MRP_MISMATCH: "MRP wrong",
  MRP_TEXT_TOO_SMALL: "MRP printed too small",
  TAX_INCLUSIVE_NOTE_MISSING: "\"Incl. of all taxes\" missing",
  BATCH_NUMBER_MISSING: "Batch number missing",
  MFG_DATE_MISSING: "Mfg date missing",
  EXPIRY_DATE_MISSING: "Expiry date missing",
  MANUFACTURER_DETAILS_MISSING: "Manufacturer details missing",
  MANUFACTURER_ADDRESS_INCOMPLETE: "Manufacturer address incomplete",
  LICENCE_NUMBER_MISSING: "Licence number missing",
  CUSTOMER_CARE_MISSING: "Customer care missing",
  CUSTOMER_CARE_INCOMPLETE: "Customer care incomplete",
  INGREDIENT_LIST_MISSING: "Ingredient list missing",
  INGREDIENT_MISSING: "Ingredient missing",
  INGREDIENT_NOT_IN_MASTER: "Ingredient not in formula",
  INGREDIENT_ORDER_WRONG: "Ingredient order wrong",
  DIRECTIONS_OR_CAUTION_MISSING: "Directions or caution missing",
  SPELLING_ERROR: "Spelling mistake",
  UNAPPROVED_CLAIM: "Claim not approved",
  MEDICAL_CLAIM: "Medical claim not allowed",
  ABSOLUTE_CLAIM: "Absolute claim not allowed",
  NEEDS_MANUAL_CHECK: "Check by eye",
};

export const problemLabel = (type: string): string => {
  return PROBLEM_LABELS[type] ?? type.toLowerCase().replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
};

/** "Spelling mistake (3), MRP wrong" — same problem grouped with a count. */
export const summariseProblems = (types: string[]): string[] => {
  const counts = new Map<string, number>();
  types.forEach((t) => counts.set(t, (counts.get(t) ?? 0) + 1));
  return [...counts].map(([t, n]) => (n > 1 ? `${problemLabel(t)} (${n})` : problemLabel(t)));
};
