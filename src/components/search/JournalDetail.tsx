
"use client";

import { useState, useEffect, useLayoutEffect, useRef } from "react";
import type { JcrQuartile, Journal } from "@/data/journals";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  ArrowLeft,
  BookOpen,
  Globe,
  BookMarked,
  Award,
  DollarSign,
  Search,
  Bot,
  BookCopy,
  Heart,
  LineChart,
} from "lucide-react";
import JcrPartitionDisplay from "./JcrPartitionDisplay";
import { Badge } from "../ui/badge";
import { getSummary } from "@/app/actions";
import type { JournalSummaryInfo } from "@/app/actions";
import ContentBlockRenderer from "./ContentBlockRenderer";
import RelatedJournals from "./RelatedJournals";
import { useFirebase } from "@/firebase";
import { useCollection } from "@/firebase/firestore/use-collection";
import { useMemoFirebase } from "@/firebase/provider";
import { useTranslation } from "@/i18n/provider";
import { getJournalDisplayName } from "@/lib/journal-names";
import { useEdition } from "@/contexts/EditionContext";
import { usePartitionTerminology } from "@/hooks/use-partition-terminology";
import { formatIssnDisplay, getPrimaryIssn } from "@/lib/issn";
import AddToFavoritesDialog from "../favorites/AddToFavoritesDialog";
import { collection, query, where } from 'firebase/firestore';
import { Skeleton } from "../ui/skeleton";
import JournalHistoryDialog from "./JournalHistoryDialog";

interface JournalDetailProps {
  journal: Journal;
  onBack: () => void;
  onJournalSelect: (journalName: string) => void;
  onCategorySelect: (category: string, quartile?: JcrQuartile) => void;
  isHistoryRoot: boolean;
  onLoginClick?: () => void;
}

type SummaryCache = {
  [cacheKey: string]: JournalSummaryInfo;
};

function summaryCacheKey(issn: string, locale: string, editionId: string) {
  return `${getPrimaryIssn(issn)}:${locale}:${editionId}`;
}

const formatImpactFactor = (factor: number | string) => {
    const num = Number(factor);
    if (!isNaN(num) && String(factor).trim() !== "" && !String(factor).includes('<')) {
      return num.toFixed(1);
    }
    return factor;
};

const InfoItem = ({ icon: Icon, label, value, isOA }: { icon: React.ElementType, label: string, value: React.ReactNode, isOA?: boolean }) => {
    const { t } = useTranslation();
    return (
        <div className="flex min-w-0 items-start gap-2">
            <Icon aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
            <div className="min-w-0">
                <p className="text-sm font-medium text-muted-foreground">{label}</p>
                <div className="flex items-center gap-2">
                    {isOA ? <Badge variant="openAccess">{t('journal.oa')}</Badge> :
                      <div className="font-medium [overflow-wrap:anywhere]">{value || "—"}</div>}
                </div>
            </div>
        </div>
    );
};

const ApcInfoItem = ({ journalName }: { journalName: string }) => {
    const searchUrl = `https://www.google.com/search?q=${encodeURIComponent(journalName)}+article+processing+charge`;
    const { t } = useTranslation();

    return (
        <div className="flex items-start">
            <DollarSign aria-hidden="true" className="mr-2 mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
            <div>
                <p className="text-sm font-medium text-muted-foreground">{t('journal.apc')}</p>
                 <a 
                    href={searchUrl} 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="inline-flex min-h-10 items-center gap-1 font-medium text-primary hover:underline"
                >
                    {t('journal.googleSearch')} <Search className="h-4 w-4"/>
                </a>
            </div>
        </div>
    );
};

const formatIssn = (issn: string) => formatIssnDisplay(issn);

export default function JournalDetail({ journal, onBack, onJournalSelect, onCategorySelect, isHistoryRoot, onLoginClick }: JournalDetailProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
    headingRef.current?.focus({ preventScroll: true });
  }, [journal]);

  const [summaryCache, setSummaryCache] = useState<SummaryCache>({});
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const { user, firestore } = useFirebase();
  const { t, locale } = useTranslation();
  const { currentEditionId, hasHistory } = useEdition();
  const { partition, description, hasPartition } = usePartitionTerminology();
  const [isFavoritesDialogOpen, setIsFavoritesDialogOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);

  const journalId = getPrimaryIssn(journal.issn);
  const showHistoryButton = hasHistory(journalId);
  const cacheKey = summaryCacheKey(journal.issn, locale, currentEditionId);
  const summaryInfo = summaryCache[cacheKey];

  const favoritesQuery = useMemoFirebase(
    () =>
      user && firestore
        ? query(
            collection(firestore, `users/${user.uid}/favorite_journals`),
            where("journalId", "==", journalId)
          )
        : null,
    [user, firestore, journalId]
  );

  const { data: favoriteEntries, isLoading: isFavoriteLoading } = useCollection(favoritesQuery);

  const isFavorited = favoriteEntries ? favoriteEntries.length > 0 : false;

  useEffect(() => {
    if (!journal) return;

    if (summaryCache[cacheKey]) {
      setIsLoading(false);
      setError(null);
      return;
    }

    let cancelled = false;
    setIsLoading(true);
    setError(null);

    getSummary(journal, locale, currentEditionId)
      .then((result) => {
        if (cancelled) return;
        setSummaryCache((prev) => ({ ...prev, [cacheKey]: result }));
      })
      .catch((e) => {
        if (cancelled) return;
        setError(t("journal.summaryError"));
        console.error(e);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [journal, locale, currentEditionId, cacheKey, t]);

  const handleFavoriteClick = () => {
    if (!user) {
        onLoginClick?.();
        return;
    }
    setIsFavoritesDialogOpen(true);
  };


  return (
    <div className="space-y-4 animate-in fade-in-50 duration-300">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button 
          variant="outline" 
          size="icon"
          className="shrink-0"
          onClick={onBack} 
          aria-label={t('journal.back')}
        >
          <ArrowLeft className="h-4 w-4" />
        </Button>
          <div className="ml-auto flex items-center gap-2">
            {showHistoryButton && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-10 px-2.5"
                aria-label={t("journal.viewHistory")}
                title={t("journal.viewHistory")}
                onClick={() => setIsHistoryOpen(true)}
              >
                <LineChart className="h-4 w-4" />
                <span className="hidden min-[360px]:inline">{t("journal.viewHistory")}</span>
              </Button>
            )}
            <Button
              variant={isFavorited ? "default" : "outline"}
              size="icon"
              onClick={handleFavoriteClick}
              disabled={!!user && isFavoriteLoading}
              aria-pressed={isFavorited}
              aria-label={t('journal.favorite')}
            >
              <Heart className={`h-5 w-5 ${user && isFavorited ? "fill-current" : ""}`} />
            </Button>
            {user && (
              <AddToFavoritesDialog
                open={isFavoritesDialogOpen}
                onOpenChange={setIsFavoritesDialogOpen}
                journal={journal}
              />
            )}
          </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-6">
        <div className="min-w-0 flex-1">
          <h2 ref={headingRef} tabIndex={-1} className="scroll-mt-24 font-headline text-2xl font-bold leading-tight tracking-tight [overflow-wrap:anywhere] md:text-3xl">
            {getJournalDisplayName(journal)}
          </h2>
          <p className="mt-2 flex flex-wrap gap-x-2 text-sm text-muted-foreground">
            <span>ISSN / EISSN</span>
            <span className="font-code tabular-nums [overflow-wrap:anywhere]">{formatIssn(journal.issn)}</span>
          </p>
        </div>
        <div className="flex shrink-0 items-baseline gap-2 sm:flex-col sm:items-end sm:gap-1 sm:border-l sm:pl-6">
          <span className="text-sm text-muted-foreground">{t("journal.impactFactor")}</span>
          <strong className="font-headline text-2xl leading-tight tabular-nums sm:text-3xl">{formatImpactFactor(journal.impactFactor) || "—"}</strong>
        </div>
      </div>

      <JournalHistoryDialog
        journal={journal}
        open={isHistoryOpen}
        onOpenChange={setIsHistoryOpen}
      />

      <div className="space-y-4">
        <div className={hasPartition ? "journal-detail-grid" : ""}>
            {hasPartition && (
              <Card className="min-w-0 border shadow-none ring-0">
                <CardHeader className="p-4 pb-2">
                  <CardTitle className="flex items-center gap-2 font-headline text-lg">
                    <Award className="h-5 w-5 text-primary"/>
                    {partition}
                  </CardTitle>
                  <CardDescription className="sr-only">{description}</CardDescription>
                </CardHeader>
                <CardContent className="px-3 pb-4 sm:px-4">
                  <JcrPartitionDisplay journal={journal} onCategorySelect={onCategorySelect} />
                </CardContent>
              </Card>
            )}
            <Card className="min-w-0 border shadow-none ring-0">
                <CardHeader className="p-4 pb-3">
                    <CardTitle className="flex items-center gap-2 text-lg font-headline">
                        <BookOpen className="h-5 w-5 text-primary"/>
                        {t('journal.basicInfo')}
                    </CardTitle>
                </CardHeader>
                <CardContent className="grid grid-cols-2 gap-4 px-4 pb-4 md:grid-cols-1">
                    <InfoItem icon={BookCopy} label={t('journal.review')} value={journal.review === '是' ? t('yes') : journal.review === '否' ? t('no') : t('stats.oa.unknown')} />
                    <InfoItem icon={BookMarked} label="Web of Science" value={journal.webOfScience} />
                    <InfoItem icon={Globe} label={t('journal.openAccess')} value={journal.openAccess === '是' ? t('yes') : journal.openAccess === '否' ? t('no') : t('stats.oa.unknown')} isOA={journal.openAccess === '是'} />
                    {journal.openAccess === '是' && <ApcInfoItem journalName={getJournalDisplayName(journal)} />}
                </CardContent>
            </Card>
        </div>
        
        <Card className="border shadow-none ring-0">
            <CardHeader className="p-4">
                <CardTitle className="flex items-center gap-2 text-lg font-headline">
                    <Bot className="h-5 w-5 text-primary"/>
                    {t('journal.aiSummary')}
                </CardTitle>
                <CardDescription>{t('journal.aiDisclaimer')}</CardDescription>
            </CardHeader>
            <CardContent className="px-4 pb-4 [overflow-wrap:anywhere]">
                {isLoading && !summaryInfo && (
                  <div className="space-y-4">
                      <Skeleton className="h-4 w-3/4" />
                      <Skeleton className="h-4 w-full" />
                      <Skeleton className="h-4 w-full" />
                  </div>
                )}
                {error && <p className="text-destructive">{error}</p>}
                {!isLoading && !error && summaryInfo?.summary && (
                  <ContentBlockRenderer blocks={summaryInfo.summary} />
                )}
            </CardContent>
        </Card>

        <section className="space-y-3 pt-2">
            <div className="space-y-1">
                <CardTitle className="flex items-center gap-2 text-lg font-headline">
                    <BookCopy className="h-5 w-5 text-primary"/>
                    {t('journal.relatedJournals')}
                </CardTitle>
                <CardDescription>{t('journal.relatedDisclaimer')}</CardDescription>
            </div>
                <RelatedJournals
                    relatedJournals={summaryInfo?.relatedJournals ?? null}
                    isLoading={isLoading && !summaryInfo}
                    error={error}
                    onJournalSelect={onJournalSelect}
                />
        </section>
      </div>
    </div>
  );
}
