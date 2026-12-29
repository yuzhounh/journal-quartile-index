"use client";

import type { JcrQuartile, Journal } from "@/data/journals";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { getPrimaryIssn, splitIssnDisplay } from "@/lib/issn";
import { useTranslation } from "@/i18n/provider";
import { getJournalDisplayName } from "@/lib/journal-names";
import { getJcrCategoryAssignments } from "@/lib/jcr-categories";
import { usePartitionTerminology } from "@/hooks/use-partition-terminology";
import { Checkbox } from "../ui/checkbox";

interface JournalListItemProps {
  category?: string;
  quartile?: JcrQuartile;
  journal: Journal;
  onClick: () => void;
  isEditing?: boolean;
  isSelected?: boolean;
  onSelectionChange?: (selected: boolean) => void;
}

const getPartitionBadgeVariant = (quartile: string) => {
    if (quartile === "Q1") return "level1";
    if (quartile === "Q2") return "level2";
    if (quartile === "Q3") return "level3";
    return "level4";
};

const formatImpactFactor = (factor: number | string) => {
    const num = Number(factor);
    if (!isNaN(num) && String(factor).trim() !== "" && !String(factor).includes('<')) {
      return num.toFixed(1);
    }
    return factor;
};

const IssnMetadataRow = ({
  issn,
  isOpenAccess,
}: {
  issn: string;
  isOpenAccess: boolean;
}) => {
  const { t } = useTranslation();
  const { print, electronic } = splitIssnDisplay(issn);

  return (
    <div className="mt-1 flex flex-wrap items-center gap-x-1 gap-y-1 text-xs sm:text-sm text-muted-foreground">
      <span className="inline-block w-[9ch] shrink-0 text-right font-code tabular-nums">
        {print}
      </span>
      <span className="shrink-0 font-code text-muted-foreground/60">/</span>
      <span className="inline-block w-[9ch] shrink-0 font-code tabular-nums">
        {electronic}
      </span>
      {isOpenAccess && <Badge className="ml-1" variant="openAccess">{t("journal.oa")}</Badge>}
    </div>
  );
};

export function JournalResults({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation();
  const { partitionShort, hasPartition } = usePartitionTerminology();
  return (
    <div className="journal-results rounded-xl border bg-card text-card-foreground">
      <div aria-hidden="true" className="journal-columns rounded-t-xl bg-muted/50 text-sm font-medium text-muted-foreground">
        <span>{t("journal.titleColumn")}</span>
        <span className="text-right">{t("journal.impactFactor")}</span>
        {hasPartition && <span className="text-right">{partitionShort}</span>}
      </div>
      {children}
    </div>
  );
}

export default function JournalListItem({ journal, category, quartile, onClick, isEditing, isSelected, onSelectionChange }: JournalListItemProps) {
  const { t } = useTranslation();
  const { partitionShort, hasPartition } = usePartitionTerminology();

  const assignments = getJcrCategoryAssignments(journal.jcrCategories, category, quartile);
  const quartiles = [...new Set(assignments.map(entry => entry.quartile).filter((q): q is JcrQuartile => !!q))].sort();
  const missing = assignments.length === 0 || assignments.some(entry => !entry.quartile);
  const handleCardClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (isEditing) {
        if (e.target instanceof HTMLInputElement) return;
        onSelectionChange?.(!isSelected);
    } else {
        onClick();
    }
};

  return (
    <Card
      className={cn("journal-result group cursor-pointer transition-colors hover:bg-muted/50 focus-within:bg-muted/50", isSelected && "bg-primary/10 ring-2 ring-primary hover:bg-primary/10")}
      data-selected={isSelected || undefined}
      onClick={handleCardClick}
    >
      <CardContent className="flex items-center gap-3 p-3 sm:px-4 sm:py-3">
        {isEditing && (
            <Checkbox
                checked={isSelected}
                onClick={event => event.stopPropagation()}
                onCheckedChange={onSelectionChange}
                className="h-5 w-5"
                aria-label={`Select journal ${getJournalDisplayName(journal)}`}
            />
        )}
        <div className="journal-list-layout min-w-0 flex-1">
            <div className="min-w-0 flex-1">
              <p className="font-headline text-base font-semibold leading-snug [overflow-wrap:anywhere]">
                {isEditing ? getJournalDisplayName(journal) : (
                  <button
                    type="button"
                    data-journal-id={getPrimaryIssn(journal.issn)}
                    className="block max-w-full scroll-mt-24 rounded text-left group-hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    title={getJournalDisplayName(journal)}
                    onClick={(event) => { event.stopPropagation(); onClick(); }}
                  >
                    {getJournalDisplayName(journal)}
                  </button>
                )}
              </p>
              <IssnMetadataRow
                issn={journal.issn}
                isOpenAccess={journal.openAccess === "是"}
              />
            </div>

            <div className="journal-metric">
              <span className="text-xs text-muted-foreground">{t("journal.impactFactor")}</span>
              <span className="font-headline text-lg font-semibold tabular-nums">{formatImpactFactor(journal.impactFactor) || "—"}</span>
            </div>
            {hasPartition && (
              <div className="journal-metric text-right">
                <span className="text-xs text-muted-foreground">{partitionShort}</span>
                <div className="flex flex-wrap items-center justify-end gap-0.5 sm:gap-1">
                  {quartiles.map(q => (
                    <Badge key={q} variant={getPartitionBadgeVariant(q)} className="min-w-[1.625rem] justify-center px-0.5 tabular-nums sm:min-w-8 sm:px-1.5">{q}</Badge>
                  ))}
                  {missing && <span className="text-xs leading-none text-muted-foreground" title={t("stats.partitionUnavailable")}>—<span className="sr-only">{t("stats.partitionUnavailable")}</span></span>}
                </div>
              </div>
            )}
        </div>
      </CardContent>
    </Card>
  );
}
