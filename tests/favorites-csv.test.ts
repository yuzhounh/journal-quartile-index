import assert from "node:assert/strict";
import test from "node:test";
import { getEditionDisplayLabel } from "../src/lib/edition-label";
import {
  buildJournalExportTable, deriveListNameFromFilename,
  groupImportRowsByListName, journalCsvFilename,
} from "../src/lib/favorites-csv";
import { makeCollection } from "./fixtures";

test("exports keep the JCR edition, even when the same journal is in several years", () => {
  for (const edition of makeCollection().editions) {
    const editionLabel = getEditionDisplayLabel(edition);
    const [headers, row] = buildJournalExportTable(edition.journals, {
      editionLabel, hasPartition: true, partitionHeader: "Quartiles",
      includeListName: true, listName: "Clinical", locale: "en",
    });
    const record = Object.fromEntries(headers.map((key, index) => [key, String(row[index])]));
    assert.equal(record["JCR Edition"], "JCR " + edition.partitionYear);
    const name = journalCsvFilename("Selected-Clinical", editionLabel);
    assert.match(name, new RegExp("^JCR_" + edition.partitionYear + "-"));
    assert.equal(deriveListNameFromFilename(name, true), "Clinical");
    assert.deepEqual(groupImportRowsByListName([record], "Default").get("Clinical"), new Set(["1234-5678"]));
  }
});

test("legacy CSVs without an edition still import under the original inferred name", () => {
  const name = deriveListNameFromFilename("JCR_2025-Custom.csv");
  assert.equal(name, "JCR 2025-Custom");
  const groups = groupImportRowsByListName([{ "ISSN/EISSN": "1234-5678" }], name);
  assert.deepEqual(groups.get(name), new Set(["1234-5678"]));
});
