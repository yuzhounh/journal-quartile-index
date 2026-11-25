import { getJcrReleaseYear } from "@aji/core";
export { getJcrReleaseYear } from "@aji/core";

export function getEditionDisplayLabel(edition: { impactFactorYear: number }): string {
  return `JCR ${getJcrReleaseYear(edition.impactFactorYear)}`;
}
