"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { useTranslation } from "@/i18n/provider";
import { usePartitionTerminology } from "@/hooks/use-partition-terminology";
import { getMajorCategoryName } from "@/i18n/categories";
import { getCategoryMeta } from "@/lib/category-meta";
import { cn } from "@/lib/utils";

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
    <div className="space-y-6 animate-in fade-in-50 duration-300">
      <div className="space-y-2">
        <h2 className="font-headline text-2xl md:text-3xl font-bold tracking-tight">
          {t("categories.browseTitle")}
        </h2>
        <p className="text-muted-foreground">{browseSubtitle}</p>
      </div>

      <Input type="search" value={query} onChange={event => setQuery(event.target.value)}
        placeholder={t("categories.filterPlaceholder")} aria-label={t("categories.filterPlaceholder")}
        className="min-h-10 max-w-md" />
      {visibleCategories.length === 0 && <p role="status">{t("categories.noMatch")}</p>}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 md:gap-4">
        {visibleCategories.map(([category, count]) => {
          const meta = getCategoryMeta(category);
          const Icon = meta.icon;
          const name = getMajorCategoryName(category, locale);

          return (
            <Card
              key={category}
              className="cursor-pointer transition-all duration-200 hover:shadow-card-hover hover:ring-primary/30 group h-full"
            >
              <CardContent className="h-full p-0">
                <button type="button" className="flex h-full w-full flex-col rounded-xl p-4 text-left" onClick={() => onCategorySelect(category)}>
                <div className="flex items-start gap-3">
                  <div
                    className={cn(
                      "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-transform group-hover:scale-105",
                      meta.bgClass
                    )}
                  >
                    <Icon className={cn("h-5 w-5", meta.accentClass)} />
                  </div>
                  <p
                    className="min-w-0 break-words pt-1.5 font-headline text-sm font-semibold leading-snug lg:text-[0.9375rem]"
                    title={name}
                  >
                    {name}
                  </p>
                </div>
                <p className="mt-auto pl-[52px] pt-2 text-sm text-muted-foreground">
                  <span className="tabular-nums">{count}</span> {t("categories.journals")}
                </p>
                </button>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
