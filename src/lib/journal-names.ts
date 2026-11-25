import type { Journal } from "@/data/types";

type JournalNames = Pick<Journal, "journalName" | "displayName" | "nameAliases">;

export function getJournalDisplayName(journal: JournalNames): string {
  return journal.displayName ?? journal.journalName;
}

export function matchesJournalName(journal: JournalNames, lowercasedQuery: string): boolean {
  return journal.journalName.toLowerCase().includes(lowercasedQuery) ||
    (journal.displayName?.toLowerCase().includes(lowercasedQuery) ?? false) ||
    (journal.nameAliases?.some(name => name.toLowerCase().includes(lowercasedQuery)) ?? false);
}
