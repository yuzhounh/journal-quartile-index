"use client";

import type { JcrQuartile, Journal } from "@/data/journals";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { splitIssnDisplay } from "@/lib/issn";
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
    <div className="mt-1.5 flex flex-nowrap items-center gap-x-1 text-xs md:text-sm text-muted-foreground">
      <span className="inline-block w-[9ch] shrink-0 text-right font-code tabular-nums">
        {print}
      </span>
      <span className="shrink-0 font-code text-muted-foreground/60">/</span>
      <span className="inline-block w-[9ch] shrink-0 font-code tabular-nums">
        {electronic}
      </span>
      <div className="flex shrink-0 items-center gap-1.5 pl-1">
        {isOpenAccess && <Badge variant="openAccess">{t("journal.oa")}</Badge>}
      </div>
    </div>
  );
};

export default function JournalListItem({ journal, category, quartile, onClick, isEditing, isSelected, onSelectionChange }: JournalListItemProps) {
  const { t } = useTranslation();
  const { partitionShort, hasPartition } = usePartitionTerminology();

  const assignments = getJcrCategoryAssignments(journal.jcrCategories, category, quartile);
  const quartiles = [...new Set(assignments.map(entry => entry.quartile).filter(Boolean))].sort();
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
      className={cn("cursor-pointer transition-all duration-200 hover:shadow-card-hover hover:ring-primary/30", isSelected && "ring-2 ring-primary shadow-card-hover")}
      onClick={handleCardClick}
    >
      <CardContent className="p-4 md:py-4 md:px-5 flex items-center gap-4">
        {isEditing && (
            <Checkbox
                checked={isSelected}
                onCheckedChange={onSelectionChange}
                className="h-5 w-5"
                aria-label={`Select journal ${getJournalDisplayName(journal)}`}
            />
        )}
        <div className="journal-list-layout flex flex-col md:flex-row md:items-center md:justify-between gap-3 md:gap-6 w-full min-w-0">
            <div className="min-w-0 flex-1">
              <p className="font-headline text-base md:text-lg font-semibold leading-snug truncate">{getJournalDisplayName(journal)}</p>
              <IssnMetadataRow
                issn={journal.issn}
                isOpenAccess={journal.openAccess === "是"}
              />
            </div>

            <div className="journal-list-metrics flex items-center gap-0 md:items-start md:gap-8 shrink-0 md:pl-4 md:border-l md:border-border/60">
                <div className="flex flex-row items-center gap-2 w-[9.5rem] shrink-0 md:w-auto md:flex-col md:items-end md:gap-0 md:min-w-[72px]">
                    <p className="text-[10px] md:text-xs uppercase tracking-wide text-muted-foreground font-medium leading-none md:h-4 flex items-center whitespace-nowrap">{t('journal.impactFactor')}</p>
                    <div className="md:mt-1 h-7 flex items-center">
                        <p className="font-headline font-semibold text-base tabular-nums leading-none">{formatImpactFactor(journal.impactFactor)}</p>
                    </div>
                </div>
                {hasPartition && quartiles.length > 0 && (
                <div className="flex flex-row items-center gap-2 md:flex-col md:items-end md:gap-0 md:min-w-[56px]">
                    <p className="text-[10px] md:text-xs uppercase tracking-wide text-muted-foreground font-medium leading-none md:h-4 flex items-center whitespace-nowrap">{partitionShort}</p>
                    <div className="md:mt-1 h-7 flex items-center">
                        {quartiles.map(quartile => (
                          <Badge key={quartile} variant={getPartitionBadgeVariant(quartile ?? "")} className="text-sm px-2 py-0.5">{quartile}</Badge>
                        ))}
                    </div>
                </div>
                )}
            </div>
        </div>
      </CardContent>
    </Card>
  );
}
