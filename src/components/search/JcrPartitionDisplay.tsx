"use client";

import { useId } from "react";
import { Badge, badgeVariants } from "@/components/ui/badge";
import type { JcrCategory, JcrQuartile, Journal } from "@/data/journals";
import { useTranslation } from "@/i18n/provider";
import { getMinorCategoryName } from "@/i18n/categories";
import { getJcrCategoryKey } from "@/lib/jcr-categories";
import { cn } from "@/lib/utils";

type PartitionGroup = {
  id: string;
  year?: number;
  current?: boolean;
  categories: JcrCategory[];
};

type Properties =
  | { journal: Journal; onCategorySelect: (category: string, quartile?: JcrQuartile) => void; groups?: never }
  | { journal?: never; onCategorySelect?: never; groups: PartitionGroup[] };

const variants = { Q1: "level1", Q2: "level2", Q3: "level3", Q4: "level4" } as const;

export default function JcrPartitionDisplay({ journal, groups, onCategorySelect }: Properties) {
  const { t, locale } = useTranslation();
  const tableId = useId();
  const compact = Boolean(groups);
  const sections: PartitionGroup[] = groups ?? [{ id: "current", categories: journal?.jcrCategories ?? [] }];
  if (!sections.some(section => section.categories.length > 0)) {
    return <p className="text-sm text-muted-foreground">{t("journal.historyNoPartitionData")}</p>;
  }

  const cellPadding = compact ? "py-2 sm:py-2.5" : "py-2";
  const quartileHeader = tableId + "-quartile";
  const rankHeader = tableId + "-rank";

  return (
    <div className="overflow-x-auto" role="region" aria-label={t("journal.jcrPartition")} tabIndex={0}>
      <table className={cn("w-full table-fixed", compact ? "text-xs sm:text-sm" : "text-sm")}>
        <colgroup>
          {compact && <col className="w-[4.5rem] sm:w-24" />}
          <col />
          <col className={compact ? "w-[3.25rem] sm:w-24" : "w-[5.5rem]"} />
          <col className={compact ? "w-16 sm:w-28" : "w-[6.5rem]"} />
        </colgroup>
        <thead className="border-b text-muted-foreground">
          <tr>
            {compact && (
              <th scope="col" className={cn("whitespace-nowrap pr-1 text-left font-medium", cellPadding)}>
                {t("journal.historyJcrColumn")}
              </th>
            )}
            <th scope="col" className={cn("text-left font-medium", cellPadding)}>{t("journal.jcrCategory")}</th>
            <th id={quartileHeader} scope="col" className={cn("whitespace-nowrap pl-4 text-right font-medium", cellPadding)}>{t("journal.jcrQuartile")}</th>
            <th id={rankHeader} scope="col" className={cn("whitespace-nowrap pl-8 text-right font-medium", cellPadding)}>{t("journal.jcrRank")}</th>
          </tr>
        </thead>
        {sections.map(section => {
          const byCategory = new Map<string, JcrCategory[]>();
          for (const entry of section.categories) {
            const key = getJcrCategoryKey(entry.name);
            const entries = byCategory.get(key);
            if (entries) entries.push(entry);
            else byCategory.set(key, [entry]);
          }
          const yearHeader = tableId + "-" + section.id;
          const hasYear = section.year !== undefined;

          return (
            <tbody key={section.id} className={cn(hasYear && "border-b last:border-b-0", section.current && "bg-primary/5")}>
              {[...byCategory].flatMap(([name, entries], index) => {
                const categoryHeader = tableId + "-" + section.id + "-category-" + index;
                const headers = hasYear ? yearHeader + " " + categoryHeader : categoryHeader;
                const displayName = getMinorCategoryName(name, locale);
                return entries.map(({ name: sourceName, quartile, rank }, position) => (
                  <tr key={sourceName} className={cn(!compact && position === 0 && "border-t")}>
                    {hasYear && index === 0 && position === 0 && (
                      <th id={yearHeader} scope="rowgroup" rowSpan={section.categories.length}
                        className={cn("pr-1 text-left align-top font-semibold tabular-nums", cellPadding)}>
                        {section.year}
                      </th>
                    )}
                    {position === 0 && (
                      <th id={categoryHeader} scope="row" rowSpan={entries.length}
                        className={cn("pr-1 text-left align-top font-normal break-words", !onCategorySelect && cellPadding)}>
                        {onCategorySelect ? (
                          <button type="button" onClick={() => onCategorySelect(name)}
                            className="inline-flex min-h-10 min-w-10 max-w-full items-center rounded-md px-1.5 py-1 text-left text-foreground motion-safe:transition-colors hover:bg-muted/60 active:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                            <span className="min-w-0">{displayName}</span>
                          </button>
                        ) : displayName}
                      </th>
                    )}
                    <td headers={headers + " " + quartileHeader} className={cn("pl-4 text-right", !onCategorySelect && cellPadding)}>
                      {quartile && onCategorySelect ? (
                        <button type="button" onClick={() => onCategorySelect(name, quartile)}
                          aria-label={t("journal.browseCategoryQuartile", { category: displayName, quartile })}
                          className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-md hover:bg-muted active:bg-muted/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                          <span className={badgeVariants({ variant: variants[quartile] })}>{quartile}</span>
                        </button>
                      ) : quartile ? <Badge variant={variants[quartile]}>{quartile}</Badge> : "—"}
                    </td>
                    <td headers={headers + " " + rankHeader} className={cn("pl-8 text-right font-mono whitespace-nowrap", cellPadding)}>{rank ?? "—"}</td>
                  </tr>
                ));
              })}
            </tbody>
          );
        })}
      </table>
      {sections.some(section => section.categories.some(({ quartile }) => !quartile)) && (
        <p className="mt-2 text-xs text-muted-foreground">{t("journal.jcrMissingCategoryMetrics")}</p>
      )}
    </div>
  );
}
