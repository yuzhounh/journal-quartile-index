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
    <div className="jcr-partitions overflow-x-auto rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring" role="region" aria-label={t("journal.jcrPartition")} tabIndex={0}>
      <table className={cn("w-full table-fixed", compact ? "jcr-history text-xs sm:text-sm" : "text-sm")}>
        <colgroup>
          {compact && <col className="jcr-year" />}
          <col />
          <col className="jcr-quartile" />
          <col className="jcr-rank" />
        </colgroup>
        <thead className="border-b text-muted-foreground">
          <tr>
            {compact && (
              <th scope="col" className={cn("whitespace-nowrap pr-1 text-left font-medium", cellPadding)}>
                <span className="jcr-full-year">{t("journal.historyJcrColumn")}</span>
                <span className="jcr-short-year" aria-hidden="true">JCR</span>
              </th>
            )}
            <th scope="col" className={cn("text-left font-medium", onCategorySelect && "pl-1.5", cellPadding)}>{t("journal.jcrCategory")}</th>
            <th id={quartileHeader} scope="col" className={cn("whitespace-nowrap text-center font-medium", cellPadding)}>{t("journal.jcrQuartile")}</th>
            <th id={rankHeader} scope="col" className={cn("whitespace-nowrap text-right font-medium", cellPadding)}>{t("journal.jcrRank")}</th>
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
                  <tr key={sourceName} className={cn(position === 0 && index > 0 && "border-t border-border/70", onCategorySelect && "hover:bg-muted/40 focus-within:bg-muted/40")}>
                    {hasYear && index === 0 && position === 0 && (
                      <th id={yearHeader} scope="rowgroup" rowSpan={section.categories.length}
                        className={cn("pr-1 text-left align-top font-semibold tabular-nums", cellPadding)}>
                        {section.year}
                      </th>
                    )}
                    {position === 0 && (
                      <th id={categoryHeader} scope="row" rowSpan={entries.length}
                        className={cn("pr-1 text-left align-middle font-normal [overflow-wrap:anywhere]", !onCategorySelect && cellPadding)}>
                        {onCategorySelect ? (
                          <button type="button" onClick={() => onCategorySelect(name)}
                            className="inline-flex min-h-10 min-w-10 max-w-full items-center rounded-md px-1.5 py-2 text-left font-medium text-primary dark:text-blue-300 underline-offset-4 hover:underline active:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring">
                            <span className="min-w-0">{displayName}</span>
                          </button>
                        ) : displayName}
                      </th>
                    )}
                    <td headers={headers + " " + quartileHeader} className={cn("text-center", !onCategorySelect && cellPadding)}>
                      {sourceName !== name && (
                        <span className="block pt-1 text-xs font-medium text-muted-foreground">
                          {sourceName.slice(name.length).replace(/[()]/g, "").trim()}
                        </span>
                      )}
                      {quartile && onCategorySelect ? (
                        <button type="button" onClick={() => onCategorySelect(name, quartile)}
                          aria-label={t("journal.browseCategoryQuartile", { category: displayName, quartile })}
                          className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-md hover:bg-muted active:bg-muted/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                          <span className={badgeVariants({ variant: variants[quartile] })}>{quartile}</span>
                        </button>
                      ) : quartile ? <Badge variant={variants[quartile]}>{quartile}</Badge> : "—"}
                    </td>
                    <td headers={headers + " " + rankHeader} className={cn("whitespace-nowrap text-right tabular-nums", cellPadding)}>{rank ?? "—"}</td>
                  </tr>
                ));
              })}
            </tbody>
          );
        })}
      </table>
      {sections.some(section => section.categories.some(({ quartile, rank }) => !quartile || !rank)) && (
        <p className="mt-2 text-xs text-muted-foreground">{t("journal.jcrMissingCategoryMetrics")}</p>
      )}
    </div>
  );
}
