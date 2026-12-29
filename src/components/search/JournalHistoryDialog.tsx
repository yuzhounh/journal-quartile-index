"use client";

import { useEffect, useMemo, useState } from "react";
import type { Journal, JournalDataset } from "@/data/journals";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import JcrPartitionDisplay from "./JcrPartitionDisplay";
import {
  CartesianGrid,
  LabelList,
  Line,
  LineChart,
  XAxis,
  YAxis,
} from "recharts";
import { useEdition } from "@/contexts/EditionContext";
import { useTranslation } from "@/i18n/provider";
import { getJournalDisplayName } from "@/lib/journal-names";
import {
  buildJournalHistory,
  type JournalIfHistoryPoint,
} from "@/lib/journal-history";
import { getPrimaryIssn } from "@/lib/issn";

type JournalHistoryDialogProps = {
  journal: Journal;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

const ifChartConfig = {
  impactFactor: {
    label: "IF",
    color: "hsl(var(--primary))",
  },
} satisfies ChartConfig;

function IfHistoryChart({
  points,
  currentEditionId,
}: {
  points: JournalIfHistoryPoint[];
  currentEditionId: string;
}) {
  const { t } = useTranslation();

  const [tapTooltip, setTapTooltip] = useState(false);
  useEffect(() => {
    const coarsePointer = window.matchMedia("(pointer: coarse)");
    const update = () => setTapTooltip(coarsePointer.matches);
    update();
    coarsePointer.addEventListener("change", update);
    return () => coarsePointer.removeEventListener("change", update);
  }, []);

  const chartData = useMemo(
    () =>
      points.map((point) => ({
        jcrLabel: point.jcrLabel,
        impactFactor: point.impactFactor,
        display: point.impactFactorDisplay,
        isCurrent: point.editionId === currentEditionId,
      })),
    [points, currentEditionId]
  );

  const numericPoints = chartData.filter(
    (point) => point.impactFactor !== null
  );

  if (numericPoints.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">
        {t("journal.historyNoIfData")}
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <ChartContainer config={ifChartConfig} className="h-[240px] w-full sm:h-[300px]">
        <LineChart
          data={numericPoints}
          margin={{ top: 28, right: 20, left: 0, bottom: 0 }}
        >
          <CartesianGrid vertical={false} />
          <XAxis
            dataKey="jcrLabel"
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            interval="preserveStartEnd"
            tickFormatter={(v: string) => v.replace(/^JCR\s*/, "")}
          />
          <YAxis tickLine={false} axisLine={false} tickMargin={4} width={32} />
          <ChartTooltip
            trigger={tapTooltip ? "click" : "hover"}
            content={
              <ChartTooltipContent
                hideLabel
                formatter={(_value, _name, item) => {
                  const point = item.payload as (typeof chartData)[number];
                  return `${point.jcrLabel} · ${t("journal.impactFactor")} ${point.display}`;
                }}
              />
            }
          />
          <Line
            type="linear"
            dataKey="impactFactor"
            stroke="var(--color-impactFactor)"
            strokeWidth={2}
            isAnimationActive={false}
            dot={({ cx, cy, payload }) => {
              const point = payload as { isCurrent?: boolean; display?: string };
              if (cx == null || cy == null) return <g />;
              return (
                <circle
                  key={`${cx}-${cy}`}
                  cx={cx}
                  cy={cy}
                  r={point.isCurrent ? 6 : 4}
                  fill={
                    point.isCurrent
                      ? "hsl(var(--primary))"
                      : "hsl(var(--background))"
                  }
                  stroke="hsl(var(--primary))"
                  strokeWidth={2}
                />
              );
            }}
            activeDot={{ r: 6 }}
          >
            <LabelList
              dataKey="display"
              position="top"
              offset={12}
              className="fill-foreground text-[11px] font-semibold tabular-nums"
            />
          </Line>
        </LineChart>
      </ChartContainer>
      <p className="text-center text-xs text-muted-foreground">{t("journal.historyIfAxisLabel")}</p>
    </div>
  );
}

export default function JournalHistoryDialog({
  journal,
  open,
  onOpenChange,
}: JournalHistoryDialogProps) {
  const { loadHistory, currentEditionId } = useEdition();
  const { t } = useTranslation();
  const primaryIssn = getPrimaryIssn(journal.issn);
  const [loaded, setLoaded] = useState<{ issn: string; editions: JournalDataset[] } | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setError(false);
    loadHistory(primaryIssn).then(editions => {
      if (!cancelled) setLoaded({ issn: primaryIssn, editions });
    }).catch(() => { if (!cancelled) setError(true); });
    return () => { cancelled = true; };
  }, [open, primaryIssn, loadHistory, attempt]);
  const editions = loaded?.issn === primaryIssn ? loaded.editions : null;

  const { ifHistory, partitionHistory } = useMemo(
    () => buildJournalHistory(editions || [], primaryIssn),
    [editions, primaryIssn]
  );

  const partitionHistoryDesc = useMemo(
    () =>
      [...partitionHistory].sort(
        (a, b) =>
          b.jcrReleaseYear - a.jcrReleaseYear
      ),
    [partitionHistory]
  );

  const defaultTab =
    ifHistory.length > 1
      ? "if"
      : partitionHistory.length > 0
        ? "partition"
        : "if";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] w-[calc(100vw-1.5rem)] max-w-3xl grid-cols-[minmax(0,1fr)] content-start gap-3 overflow-y-auto overflow-x-hidden p-4 sm:gap-4 sm:p-6">
        <DialogHeader className="pr-6">
          <DialogTitle className="text-left text-lg">{t("journal.historyTitle")}</DialogTitle>
          <DialogDescription className="text-left [overflow-wrap:anywhere]">
            {getJournalDisplayName(journal)}
          </DialogDescription>
        </DialogHeader>

        {error ? (
          <div className="space-y-3 py-6 text-center" role="alert">
            <p className="text-sm text-destructive">{t("edition.loadError")}</p>
            <button type="button" className="min-h-10 rounded-md border px-4 text-sm" onClick={() => setAttempt(value => value + 1)}>{t("edition.retry")}</button>
          </div>
        ) : !editions ? <p className="py-8 text-center text-sm text-muted-foreground" role="status">{t("edition.loading")}</p> : (
        <Tabs defaultValue={defaultTab} className="w-full">
          <TabsList className="grid h-10 w-full grid-cols-2 items-stretch">
            <TabsTrigger className="h-full py-0" value="if" disabled={ifHistory.length === 0}>
              {t("journal.historyIfTab")}
            </TabsTrigger>
            <TabsTrigger
              className="h-full py-0"
              value="partition"
              disabled={partitionHistory.length === 0}
            >
              {t("journal.historyPartitionTab")}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="if" className="mt-4">
            <IfHistoryChart
              points={ifHistory}
              currentEditionId={currentEditionId}
            />
          </TabsContent>

          <TabsContent value="partition" className="mt-3">
            <JcrPartitionDisplay
              groups={partitionHistoryDesc.map(row => ({
                id: row.editionId,
                year: row.jcrReleaseYear,
                categories: row.categories,
                current: row.editionId === currentEditionId,
              }))}
            />
          </TabsContent>
        </Tabs>
        )}
      </DialogContent>
    </Dialog>
  );
}
