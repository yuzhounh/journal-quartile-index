

"use client";

import { useState, useMemo, ChangeEvent, useRef } from "react";
import type { Journal } from "@/data/journals";
import { Input } from "@/components/ui/input";
import JournalPagination from "./JournalPagination";
import { Search, Download, Pencil, X, Heart } from "lucide-react";
import CategoryStats from "./CategoryStats";
import { useTranslation } from "@/i18n/provider";
import { usePartitionTerminology } from "@/hooks/use-partition-terminology";
import { matchesJournalName } from "@/lib/journal-names";
import JournalListItem, { JournalResults } from "./JournalListItem";
import { triggerCsvDownload } from "@/lib/csv-download";
import { buildJournalExportTable, journalCsvFilename } from "@/lib/favorites-csv";
import { Button } from "../ui/button";
import { Checkbox } from "../ui/checkbox";
import AddToFavoritesDialog from "../favorites/AddToFavoritesDialog";
import { Card, CardContent } from "../ui/card";
import { useFirebase } from "@/firebase";
import { cn } from "@/lib/utils";
import { getPrimaryIssn } from "@/lib/issn";

const SEARCH_EXAMPLES = ["Nature", "Cell", "Lancet", "IEEE"];

interface SearchPageProps {
  journals: Journal[];
  onJournalSelect: (journal: Journal) => void;
  searchTerm: string;
  setSearchTerm: (term: string) => void;
  currentPage: number;
  setCurrentPage: (page: number) => void;
}

const JOURNALS_PER_PAGE = 20;

export default function SearchPage({
  journals, onJournalSelect, searchTerm, setSearchTerm, currentPage, setCurrentPage,
}: SearchPageProps) {
  const searchInputRef = useRef<HTMLInputElement>(null);
  const { user } = useFirebase();
  const { t, locale } = useTranslation();
  const { exportPartitionHeader, hasPartition, editionLabel } = usePartitionTerminology();

  // Batch edit state
  const [isEditing, setIsEditing] = useState(false);
  const [selectedJournals, setSelectedJournals] = useState<Set<string>>(new Set());
  const [isAddToFavoritesOpen, setIsAddToFavoritesOpen] = useState(false);


  const query = searchTerm.trim();
  const filteredJournals = useMemo(() => {
    if (query.length < 3) return [];
    const lowercasedTerm = query.toLowerCase();
    const normalized = lowercasedTerm.replace(/[\s\u2010-\u2015\u2212\uFF0D-]/g, "");
    const issn = /^\d{4}\d{0,3}[\dx]?$/.test(normalized) ? normalized : null;
    return journals
      .filter((journal) =>
        matchesJournalName(journal, lowercasedTerm) ||
        (issn && journal.issn.toLowerCase().replace(/-/g, "").includes(issn))
      )
      .sort((a, b) => {
        const factorA = typeof a.impactFactor === 'number' ? a.impactFactor : 0;
        const factorB = typeof b.impactFactor === 'number' ? b.impactFactor : 0;
        return factorB - factorA;
      });
  }, [query, journals]);

  const totalPages = Math.ceil(filteredJournals.length / JOURNALS_PER_PAGE);

  const paginatedJournals = useMemo(() => {
    const startIndex = (currentPage - 1) * JOURNALS_PER_PAGE;
    return filteredJournals.slice(startIndex, startIndex + JOURNALS_PER_PAGE);
  }, [filteredJournals, currentPage]);

  const handleSearchChange = (event: ChangeEvent<HTMLInputElement>) => {
    setSearchTerm(event.target.value);
    setCurrentPage(1);
    setIsEditing(false);
    setSelectedJournals(new Set());
  };

  const handleClearSearch = () => {
    setSearchTerm("");
    setCurrentPage(1);
    setIsEditing(false);
    setSelectedJournals(new Set());
    searchInputRef.current?.focus();
  };
  
  const handlePageChange = (page: number) => {
    if (page >= 1 && page <= totalPages) {
      setCurrentPage(page);
      window.scrollTo(0, 0);
    }
  };

  const handleExport = () => {
    const isExportingSelection = isEditing && selectedJournals.size > 0;
    const journalsForExport = isExportingSelection
      ? filteredJournals.filter(j => selectedJournals.has(getPrimaryIssn(j.issn)))
      : filteredJournals;

    if (journalsForExport.length === 0) return;
    
    const filename = journalCsvFilename(
      (isExportingSelection ? "Selected-" : "") + "Search-results-for-" + query, editionLabel
    );
    const exportTable = buildJournalExportTable(journalsForExport, {
      hasPartition,
      partitionHeader: exportPartitionHeader,
      editionLabel,
      locale,
    });

    triggerCsvDownload(exportTable, filename);
  };
  
  // --- Batch Edit Handlers ---
  const toggleEditing = () => {
    setIsEditing(!isEditing);
    setSelectedJournals(new Set());
  };

  const handleSelectionChange = (journalId: string, selected: boolean) => {
    const newSelection = new Set(selectedJournals);
    if (selected) {
      newSelection.add(journalId);
    } else {
      newSelection.delete(journalId);
    }
    setSelectedJournals(newSelection);
  };

  const handleSelectAll = (checked: boolean | "indeterminate") => {
    if (checked) {
      const allJournalIds = new Set(filteredJournals.map(j => getPrimaryIssn(j.issn)));
      setSelectedJournals(allJournalIds);
    } else {
      setSelectedJournals(new Set());
    }
  };

  const handleSelectPage = (checked: boolean | "indeterminate") => {
    const pageIds = paginatedJournals.map((j) => getPrimaryIssn(j.issn));
    setSelectedJournals((prev) => {
      const next = new Set(prev);
      if (checked) {
        pageIds.forEach((id) => next.add(id));
      } else {
        pageIds.forEach((id) => next.delete(id));
      }
      return next;
    });
  };
  
  const isAllSelected = filteredJournals.length > 0 && selectedJournals.size === filteredJournals.length;
  const isPageSelected =
    paginatedJournals.length > 0 &&
    paginatedJournals.every((j) => selectedJournals.has(getPrimaryIssn(j.issn)));
  const isSomeSelected = selectedJournals.size > 0;
  const selectAllCheckboxState: boolean | "indeterminate" = isAllSelected
    ? true
    : isSomeSelected
      ? "indeterminate"
      : false;
  const selectPageCheckboxState: boolean | "indeterminate" = isPageSelected
    ? true
    : paginatedJournals.some((j) => selectedJournals.has(getPrimaryIssn(j.issn)))
      ? "indeterminate"
      : false;

  const showInitialMessage = query.length < 3;
  const showNoResultsMessage = query.length >= 3 && filteredJournals.length === 0;
  const hasResults = filteredJournals.length > 0;

  const handleExampleClick = (term: string) => {
    setSearchTerm(term);
    setCurrentPage(1);
    setIsEditing(false);
    setSelectedJournals(new Set());
  };

  const renderActionToolbar = () => {
    if (filteredJournals.length === 0) return null;
    return (
        <div className="flex flex-wrap items-center justify-end gap-2 [&_button>svg]:mr-0">
            {isEditing && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mr-auto">
                  <div className="flex items-center gap-2">
                      <Checkbox
                          id="select-page-search"
                          checked={selectPageCheckboxState}
                          onCheckedChange={handleSelectPage}
                      />
                      <label htmlFor="select-page-search" className="text-sm font-medium">
                          {t('batchEdit.selectPage', { count: paginatedJournals.length })}
                      </label>
                  </div>
                  <div className="flex items-center gap-2">
                      <Checkbox
                          id="select-all-search"
                          checked={selectAllCheckboxState}
                          onCheckedChange={handleSelectAll}
                      />
                      <label htmlFor="select-all-search" className="text-sm font-medium">
                          {t('batchEdit.selectAllResults', { count: filteredJournals.length })}
                      </label>
                  </div>
              </div>
            )}
            {user && (
              <Button variant="outline" onClick={toggleEditing}>
                  {isEditing ? <X className="mr-2 h-4 w-4" /> : <Pencil className="mr-2 h-4 w-4" />}
                  {isEditing ? t('common.cancel') : t('batchEdit.favorite.editButton')}
              </Button>
            )}
             <Button variant="outline" onClick={handleExport}>
                <Download className="mr-2 h-4 w-4" />
                {t('common.exportCsv')}
            </Button>
        </div>
    )
  }

  const BatchActionBottomBar = () => {
    if (!isEditing || !user || selectedJournals.size === 0) return null;

    const journalsToFavorite = filteredJournals.filter(j => selectedJournals.has(getPrimaryIssn(j.issn)));

    return (
      <div className="fixed bottom-0 left-0 right-0 z-50 p-4 animate-in slide-in-from-bottom-12 duration-300">
        <div className="max-w-xl mx-auto">
          <Card className="shadow-2xl ring-1 ring-border/50 backdrop-blur-sm bg-card/95">
            <CardContent className="p-3 flex items-center justify-between">
              <span className="text-sm font-medium">
                {t('batchEdit.selected', { count: selectedJournals.size })}
              </span>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={() => setIsAddToFavoritesOpen(true)}>
                  <Heart className="mr-2 h-4 w-4" />
                  {t('batchEdit.add.button')}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
        {isAddToFavoritesOpen && (
          <AddToFavoritesDialog
            open={isAddToFavoritesOpen}
            onOpenChange={setIsAddToFavoritesOpen}
            journal={journalsToFavorite[0]} // Pass a representative journal
            mode='add'
            batchJournals={journalsToFavorite}
            onSuccess={() => {
                setSelectedJournals(new Set());
                setIsEditing(false);
            }}
          />
        )}
      </div>
    );
  };


  return (
    <div className={cn("w-full", hasResults ? "space-y-3" : "space-y-6")}>
      <div className={hasResults ? "sr-only" : "text-center"}>
        <h1 className={cn(
          "font-headline font-bold tracking-tight transition-all duration-300",
          hasResults ? "text-2xl md:text-3xl" : "text-4xl md:text-5xl"
        )}>
          {t('header.title')}
        </h1>
        {!hasResults && (
          <p className="mt-2 text-lg text-muted-foreground max-w-2xl mx-auto">
            {t('header.subtitle')}
          </p>
        )}
      </div>

      <div className="relative w-full">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground pointer-events-none" />
        <Input
          ref={searchInputRef}
          type="text"
          placeholder={t('search.placeholder')}
          value={searchTerm}
          onChange={handleSearchChange}
          className={cn(
            "w-full rounded-xl bg-card pl-12 text-base focus-visible:ring-2 focus-visible:ring-ring",
            hasResults ? "h-12" : "h-14 text-lg shadow-card",
            searchTerm.length > 0 && "pr-14"
          )}
          aria-label={t('search.ariaLabel')}
        />
        {searchTerm.length > 0 && (
          <button
            type="button"
            onClick={handleClearSearch}
            className="absolute right-1 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
            aria-label={t('search.clearAriaLabel')}
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {showInitialMessage && (
        <div className="flex flex-col gap-4 w-full">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-muted-foreground">{t('search.examplesLabel')}:</span>
            {SEARCH_EXAMPLES.map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => handleExampleClick(term)}
                className="rounded-full border border-border/60 bg-muted/40 px-3 py-1 text-sm font-medium text-foreground transition-colors hover:bg-primary/10 hover:border-primary/30 hover:text-primary"
              >
                {term}
              </button>
            ))}
          </div>
          <p className="text-sm text-muted-foreground">{t('search.initial.description')}</p>
        </div>
      )}

      {filteredJournals.length > 0 && (
        <div className="space-y-3">
          <CategoryStats journals={filteredJournals} collapsible defaultOpen={false} />
          {renderActionToolbar()}
        </div>
      )}
      {showNoResultsMessage && (
          <div className="text-center py-10">
              <p role="status" className="text-muted-foreground [overflow-wrap:anywhere]">{t('search.noResults', { searchTerm })}</p>
          </div>
      )}

      {paginatedJournals.length > 0 && (
        <JournalResults>
          {paginatedJournals.map((journal) => {
            const journalId = getPrimaryIssn(journal.issn);
            return (
              <JournalListItem
                key={journal.issn}
                journal={journal}
                onClick={() => onJournalSelect(journal)}
                isEditing={isEditing}
                isSelected={selectedJournals.has(journalId)}
                onSelectionChange={(selected) => handleSelectionChange(journalId, selected)}
              />
            )
          })}
        </JournalResults>
      )}

      <JournalPagination page={currentPage} total={totalPages} onChange={handlePageChange} />
      <BatchActionBottomBar />
    </div>
  );
}
