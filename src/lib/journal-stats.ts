import type { Journal, JcrQuartile } from "@/data/types";
import { getJcrCategoryAssignments } from "./jcr-categories";

type QuartileGroup = JcrQuartile | "unavailable";
type AccessGroup = "open" | "closed" | "unknown";

export function countJournalStats(journals: readonly Journal[], category?: string, quartile?: JcrQuartile) {
  const quartileCounts: Record<QuartileGroup, number> = {
    Q1: 0, Q2: 0, Q3: 0, Q4: 0, unavailable: 0,
  };
  const accessCounts: Record<AccessGroup, number> = { open: 0, closed: 0, unknown: 0 };
  let totalAssignments = 0;
  let journalsWithCategories = 0;

  for (const journal of journals) {
    const access = journal.openAccess === "是" ? "open" : journal.openAccess === "否" ? "closed" : "unknown";
    accessCounts[access]++;
    const assignments = getJcrCategoryAssignments(journal.jcrCategories, category, quartile);
    if (assignments.length > 0) journalsWithCategories++;
    for (const { quartile } of assignments) {
      quartileCounts[quartile ?? "unavailable"]++;
      totalAssignments++;
    }
  }

  return { quartileCounts, accessCounts, totalAssignments, journalsWithCategories };
}
