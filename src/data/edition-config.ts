/** Clarivate release years are one year later than the metrics they report. */
const releases = [
  [2026, "2026-06-17"],
  [2025, "2025-06-18"],
  [2024, "2024-06-20"],
  [2023, "2023-06-28"],
  [2022, "2022-06-28"],
  [2021, "2021-06-30"],
] as const;

export const EDITION_DEFINITIONS = releases.map(([year, date]) => {
  const label = { zh: "JCR " + year, en: "JCR " + year };
  return {
    id: "jcr-" + year,
    label,
    shortLabel: label,
    partitionYear: year,
    partitionType: "jcr" as const,
    partitionReleaseDate: date,
    impactFactorYear: year - 1,
    impactFactorReleaseDate: date,
  };
});
