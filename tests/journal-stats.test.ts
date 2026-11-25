import assert from "node:assert/strict";
import test from "node:test";
import type { Journal } from "../src/data/types";
import { getJcrCategoryAssignments } from "../src/lib/jcr-categories";
import { countJournalStats } from "../src/lib/journal-stats";
import { makeCollection } from "./fixtures";

test("quartiles count category assignments while OA counts journals", () => {
  const journal = makeCollection().editions[0].journals[0];
  const journals: Journal[] = [
    { ...journal, openAccess: "是", jcrCategories: [
      { name: "A", quartile: "Q1", rank: "1/10" },
      { name: "B (SCIE)", quartile: "Q3", rank: "7/10" },
      { name: "B (SSCI)", quartile: "Q2", rank: "5/10" },
    ] },
    { ...journal, openAccess: "", jcrCategories: [
      { name: "B (SCIE)", quartile: null, rank: null },
    ] },
  ];
  assert.deepEqual(countJournalStats(journals), {
    quartileCounts: { Q1: 1, Q2: 1, Q3: 1, Q4: 0, unavailable: 1 },
    accessCounts: { open: 1, closed: 0, unknown: 1 },
    totalAssignments: 4, journalsWithCategories: 2,
  });
  assert.deepEqual(countJournalStats(journals, "B").quartileCounts,
    { Q1: 0, Q2: 1, Q3: 1, Q4: 0, unavailable: 1 });
  assert.deepEqual(getJcrCategoryAssignments(journals[0].jcrCategories, "B", "Q1"), []);
  assert.deepEqual(countJournalStats(journals, "B", "Q2").quartileCounts,
    { Q1: 0, Q2: 1, Q3: 0, Q4: 0, unavailable: 0 });
});
