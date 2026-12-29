"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Search } from "lucide-react";
import { useTranslation } from "@/i18n/provider";
import { usePartitionTerminology } from "@/hooks/use-partition-terminology";
import { getMajorCategoryName } from "@/i18n/categories";

interface CategoryBrowseProps {
  categories: [string, number][];
  onCategorySelect: (category: string) => void;
}

export default function CategoryBrowse({ categories, onCategorySelect }: CategoryBrowseProps) {
  const { t, locale } = useTranslation();
  const { browseSubtitle } = usePartitionTerminology();
  const [query, setQuery] = useState("");
  const term = query.trim().toLocaleLowerCase();
  const visibleCategories = categories.filter(([name]) =>
    name.toLocaleLowerCase().includes(term) ||
    getMajorCategoryName(name, locale).toLocaleLowerCase().includes(term)
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="space-y-1">
          <h2 className="font-headline text-2xl font-bold tracking-tight">
            {t("categories.browseTitle")}
          </h2>
          <p className="text-sm text-muted-foreground">{browseSubtitle}</p>
        </div>
        <div className="relative md:w-72 md:shrink-0">
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input type="search" value={query} onChange={event => setQuery(event.target.value)}
            placeholder={t("categories.filterPlaceholder")} aria-label={t("categories.filterPlaceholder")}
            className="h-11 bg-card pl-9" />
        </div>
      </div>
      {visibleCategories.length === 0 && <p role="status">{t("categories.noMatch")}</p>}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-x-3">
        {visibleCategories.map(([category, count]) => {
          const name = getMajorCategoryName(category, locale);

          return (
            <button
              key={category}
              type="button"
              onClick={() => onCategorySelect(category)}
              className="group flex min-h-14 items-center gap-3 rounded-lg border bg-card px-3 py-2 text-left transition-colors hover:border-primary/40 hover:bg-primary/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <span className="min-w-0 flex-1 text-[0.9375rem] font-medium leading-snug [overflow-wrap:anywhere] group-hover:text-primary">
                {name}
              </span>
              <span className="shrink-0 text-right text-sm tabular-nums text-muted-foreground">
                {count} <span className="sr-only">{t("categories.journals")}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
