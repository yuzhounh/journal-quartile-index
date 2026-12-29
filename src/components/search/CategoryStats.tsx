
"use client";

import { useEffect, useMemo, useState } from "react";
import type { JcrQuartile, Journal } from "@/data/journals";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@/components/ui/tooltip";
import { ChevronDown } from "lucide-react";
import { useTranslation } from "@/i18n/provider";
import { countJournalStats } from "@/lib/journal-stats";
import { cn } from "@/lib/utils";


interface CategoryStatsProps {
  journals: Journal[];
  category?: string;
  quartile?: JcrQuartile;
  collapsible?: boolean;
  defaultOpen?: boolean;
}

const quartileColors = {
  Q1: "hsl(var(--partition-q1))",
  Q2: "hsl(var(--partition-q2))",
  Q3: "hsl(var(--partition-q3))",
  Q4: "hsl(var(--partition-q4))",
  unavailable: "hsl(var(--muted-foreground))",
} as const;

const accessColors = {
  open: "hsl(var(--oa-open))",
  closed: "hsl(var(--oa-closed))",
  unknown: "hsl(var(--muted-foreground))",
} as const;

const StatsBarChart = ({ data, totalJournals }: { data: { name: string; count: number, fill: string }[]; totalJournals: number }) => {
    const { t } = useTranslation();
    if (!data.length || totalJournals === 0) return <div className="h-8 bg-muted rounded-md" />;

    return (
        <TooltipProvider>
            <div className="flex h-8 w-full rounded-md overflow-hidden">
                {data.map((item) => (
                    <Tooltip key={item.name} delayDuration={100}>
                        <TooltipTrigger asChild>
                            <div
                                style={{
                                    width: `${(item.count / totalJournals) * 100}%`,
                                    backgroundColor: item.fill,
                                }}
                                className="h-full transition-transform duration-200 ease-in-out hover:scale-105 hover:brightness-110"
                            />
                        </TooltipTrigger>
                        <TooltipContent>
                            <div className="text-sm p-1">
                                <p className="font-bold flex items-center gap-2">
                                    <span className="w-3 h-3 rounded-sm" style={{ backgroundColor: item.fill }} />
                                    {item.name}
                                </p>
                                <p>{t('stats.count')}: {item.count}</p>
                                <p>{t('stats.ratio')}: {((item.count / totalJournals) * 100).toFixed(1)}%</p>
                            </div>
                        </TooltipContent>
                    </Tooltip>
                ))}
            </div>
        </TooltipProvider>
    );
};


const StatsDetails = ({ title, data, total }: { title: string; data: { name: string; count: number, fill: string }[]; total: number }) => {
    
    if (total === 0) return null;

    return (
        <div className="space-y-3">
            <h4 className="text-base font-semibold text-muted-foreground">{title}</h4>
            <div className="space-y-2 text-base">
                {data.map(item => (
                    <div key={item.name} className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                           <div className="w-3 h-3 rounded-sm" style={{ backgroundColor: item.fill }} />
                           <span>{item.name}</span>
                        </div>
                        <div className="font-mono text-right">
                           <span>{item.count}</span>
                           <span className="text-muted-foreground text-sm ml-2">({((item.count / total) * 100).toFixed(1)}%)</span>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
};

function useStatsData(journals: Journal[], category?: string, quartile?: JcrQuartile) {
  const { t } = useTranslation();
  const counts = useMemo(() => countJournalStats(journals, category, quartile), [journals, category, quartile]);
  const partitionData = (Object.keys(counts.quartileCounts) as (keyof typeof quartileColors)[]).map(key => ({
    name: key === "unavailable" ? t("stats.partitionUnavailable") : key,
    count: counts.quartileCounts[key],
    fill: quartileColors[key],
  }));
  const openAccessData = (Object.keys(counts.accessCounts) as (keyof typeof accessColors)[]).map(key => ({
    name: t("stats.oa." + key),
    count: counts.accessCounts[key],
    fill: accessColors[key],
  }));
  return { ...counts, partitionData, openAccessData };
}

function StatsBody({ journals, category, quartile }: Pick<CategoryStatsProps, "journals" | "category" | "quartile">) {
  const { t } = useTranslation();
  const { partitionData, openAccessData, totalAssignments } = useStatsData(journals, category, quartile);
  const blocks = [
    {
      title: t("stats.partitionTitle"), data: partitionData, total: totalAssignments,
      note: totalAssignments > 0 ? null : t("journal.historyNoPartitionData"),
    },
    { title: t("stats.oaTitle"), data: openAccessData, total: journals.length, note: null },
  ];

  return (
    <CardContent className="px-4 pb-4 pt-0">
      <div className="grid grid-cols-1 gap-5 border-t pt-4 md:grid-cols-2 md:gap-x-8">
        {blocks.map(({ title, data, total, note }) => (
          <section key={title} className="flex min-w-0 flex-col gap-3">
            <div className="space-y-2">
              {total > 0
                ? <StatsDetails title={title} data={data} total={total} />
                : <h4 className="text-base font-semibold text-muted-foreground">{title}</h4>}
              {note && <p className="text-xs text-muted-foreground">{note}</p>}
            </div>
            {total > 0 && (
              <div className="mt-auto">
                <StatsBarChart data={data.filter(item => item.count > 0)} totalJournals={total} />
              </div>
            )}
          </section>
        ))}
      </div>
    </CardContent>
  );
}

export default function CategoryStats({ journals, category, quartile, collapsible = false, defaultOpen = true }: CategoryStatsProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(defaultOpen);

  // On phones the statistics start collapsed to keep the result list in view.
  useEffect(() => {
    if (window.innerWidth < 768) setOpen(false);
  }, []);
  const { accessCounts } = useStatsData(journals, category, quartile);
  const totalJournals = journals.length;
  const oaPercent = totalJournals > 0 ? ((accessCounts.open / totalJournals) * 100).toFixed(0) : "0";
  const summaryParts = [
    t("stats.summaryTotal", { count: totalJournals }),
    t("stats.summaryOa", { percent: oaPercent }),
  ];

  if (!collapsible) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-xl font-headline">{t('stats.title')}</CardTitle>
          <p className="text-sm tabular-nums text-muted-foreground">{summaryParts.join(" · ")}</p>
        </CardHeader>
        <StatsBody journals={journals} category={category} quartile={quartile} />
      </Card>
    );
  }

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <Card className="border shadow-none ring-0">
        <CardHeader className="px-3 py-2 sm:px-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
              <CardTitle className="sr-only">{t('stats.title')}</CardTitle>
              <p role="status" className="font-semibold tabular-nums">{summaryParts[0]}</p>
              <p className="text-sm tabular-nums text-muted-foreground">{summaryParts[1]}</p>
            </div>
            <CollapsibleTrigger asChild>
              <Button variant="ghost" size="sm" className="ml-auto h-10 shrink-0 gap-1.5 px-2 text-muted-foreground">
                {open ? t('stats.collapse') : t('stats.expand')}
                <ChevronDown className={cn("h-4 w-4 transition-transform", open && "rotate-180")} />
              </Button>
            </CollapsibleTrigger>
          </div>
        </CardHeader>
        <CollapsibleContent>
          <StatsBody journals={journals} category={category} quartile={quartile} />
        </CollapsibleContent>
      </Card>
    </Collapsible>
  );
}
