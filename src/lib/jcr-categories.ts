import type { JcrCategory, JcrQuartile } from "@/data/types";

/** Older editions give some subjects a separate rank in each citation index. */
export function getJcrCategoryKey(name: string): string {
  return name.replace(/\s*\((?:SCIE?|SSCI|AHCI|ESCI)\)$/i, "");
}

export function getJcrCategoryAssignments(
  entries: JcrCategory[],
  category?: string,
  quartile?: JcrQuartile
): JcrCategory[] {
  if (!category && !quartile) return entries;
  return entries.filter(entry =>
    (!category || getJcrCategoryKey(entry.name) === category) &&
    (!quartile || entry.quartile === quartile)
  );
}
