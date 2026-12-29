

"use client";

import * as React from "react";
import { useState, useMemo, useCallback } from "react";
import Link from "next/link";
import type { JcrCategory, JcrQuartile, Journal } from "@/data/journals";
import { AjiLogo } from "@/components/brand/AjiLogo";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
} from "@/components/ui/card";
import JournalPagination from "./JournalPagination";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetTrigger,
  SheetClose,
} from "@/components/ui/sheet";
import { ArrowLeft, BookOpen, Menu, Folder, Download, Pencil, X, Check, Trash2, FolderSync, Heart, Info, Star, Search as SearchIcon, Share2 } from "lucide-react";
import JournalDetail from "./JournalDetail";
import SearchPage from "./SearchPage";
import CategoryStats from "./CategoryStats";
import CategoryBrowse from "./CategoryBrowse";
import UserAvatar from "../auth/UserAvatar";
import { useFirebase } from "@/firebase";
import FavoritesContent, { JournalList } from "../favorites/FavoritesContent";
import AboutPage from "./AboutPage";
import { useTranslation } from "@/i18n/provider";
import { getMajorCategoryName } from "@/i18n/categories";
import { getJcrCategoryAssignments, getJcrCategoryKey } from "@/lib/jcr-categories";
import { useCollection, WithId } from "@/firebase/firestore/use-collection";
import { collection, query, getDocs, where, orderBy } from "firebase/firestore";
import { useMemoFirebase } from "@/firebase/provider";
import LoginDialog from "../auth/LoginDialog";
import JournalListItem, { JournalResults } from "./JournalListItem";
import { Checkbox } from "../ui/checkbox";
import AddToFavoritesDialog from "../favorites/AddToFavoritesDialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { useEdition } from "@/contexts/EditionContext";
import { usePartitionTerminology } from "@/hooks/use-partition-terminology";
import { editionHasPartition } from "@/data/edition-utils";
import { getPrimaryIssn } from "@/lib/issn";
import { ChunkedWriteBatch } from "@/lib/firestore-batch";
import { triggerCsvDownload } from "@/lib/csv-download";
import { buildJournalExportTable, journalCsvFilename } from "@/lib/favorites-csv";
import EditionSwitcher from "@/components/edition/EditionSwitcher";
import ShareListDialog from "../favorites/ShareListDialog";
import { getEditionDisplayLabel } from "@/lib/edition-label";
import { Alert, AlertDescription } from "@/components/ui/alert";

const JOURNALS_PER_PAGE = 20;

function getBestRankShare(assignments: JcrCategory[]): number {
  let best = Infinity;
  for (const entry of assignments) {
    if (!entry.rank) continue;
    const [position, total] = entry.rank.split("/").map(Number);
    if (total > 0) best = Math.min(best, position / total);
  }
  return best;
}

type FavoriteJournalEntry = {
  journalId: string;
  listId?: string;
};


export default function CategoryPage() {
  const { journals, currentEditionId, currentEdition } = useEdition();
  const { exportPartitionHeader, hasPartition, editionLabel } = usePartitionTerminology();
  const [categorySelection, setCategorySelection] = useState<{ name: string; quartile?: JcrQuartile } | null>(null);
  const selectedCategory = categorySelection?.name;
  const selectedQuartile = categorySelection?.quartile;
  const categoryHeadingRef = React.useRef<HTMLHeadingElement>(null);
  const listScroll = React.useRef<{ editionId: string; top: number; journalId: string; returning: boolean } | null>(null);
  const [journalHistory, setJournalHistory] = useState<Journal[]>([]);
  const [selectedJournalList, setSelectedJournalList] = useState<WithId<JournalList> | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [view, setView] = useState<'search' | 'categories' | 'favorites' | 'about'>("search");
  const { user, firestore } = useFirebase();
  const { t, locale } = useTranslation();
  
  const [searchTerm, setSearchTerm] = useState("");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  React.useEffect(() => {
    const desktop = window.matchMedia("(min-width: 820px)");
    const onChange = () => { if (desktop.matches) setMobileMenuOpen(false); };
    desktop.addEventListener("change", onChange);
    return () => desktop.removeEventListener("change", onChange);
  }, []);
  const [isLoginDialogOpen, setIsLoginDialogOpen] = useState(false);
  
  // Batch edit state
  const [isEditing, setIsEditing] = useState(false);
  const [selectedJournals, setSelectedJournals] = useState<Set<string>>(new Set());
  const [isAddToFavoritesOpen, setIsAddToFavoritesOpen] = useState(false);
  const [isMoveDialogOpen, setIsMoveDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isShareDialogOpen, setIsShareDialogOpen] = useState(false);
  const { toast } = useToast();

  const categories = useMemo(() => {
    const categoryCounts: { [key: string]: number } = {};
    for (const journal of journals) {
      const subjects = new Set(journal.jcrCategories.map(entry => getJcrCategoryKey(entry.name)));
      for (const subject of subjects) {
        categoryCounts[subject] = (categoryCounts[subject] || 0) + 1;
      }
    }
    return categoryCounts;
  }, [journals]);

  const sortedCategories = useMemo(() => {
    return Object.entries(categories).sort(
      ([, countA], [, countB]) => countB - countA
    );
  }, [categories]);

  const journalMap = useMemo(() => new Map(journals.map(j => [getPrimaryIssn(j.issn), j])), [journals]);

  const prevEditionIdRef = React.useRef(currentEditionId);

  React.useEffect(() => {
    if (prevEditionIdRef.current === currentEditionId) return;
    prevEditionIdRef.current = currentEditionId;
    listScroll.current = null;
    if (view === "search") window.scrollTo(0, 0);

    setIsEditing(false);
    setSelectedJournals(new Set());
    setCurrentPage(1);

    setJournalHistory((prev) => {
      if (prev.length === 0) return prev;
      const mapped = prev
        .map((journal) => journalMap.get(getPrimaryIssn(journal.issn)))
        .filter((journal): journal is Journal => !!journal);
      return mapped;
    });

    setCategorySelection(prev =>
      prev && editionHasPartition(currentEdition) && Object.prototype.hasOwnProperty.call(categories, prev.name)
        ? prev
        : null
    );
  }, [currentEditionId, currentEdition, journalMap, categories, view]);

  const selectedJournal = useMemo(() => {
    if (journalHistory.length === 0) return null;
    const tip = journalHistory[journalHistory.length - 1];
    return journalMap.get(getPrimaryIssn(tip.issn)) ?? null;
  }, [journalHistory, journalMap]);

  React.useLayoutEffect(() => {
    if (selectedJournal || !listScroll.current?.returning) return;
    const { editionId, top, journalId } = listScroll.current;
    listScroll.current = null;
    if (editionId !== currentEditionId) return;

    // Restore after the list and its responsive statistics have remounted.
    const frame = requestAnimationFrame(() => {
      window.scrollTo(0, top);
      const link = document.querySelector<HTMLButtonElement>('[data-journal-id="' + CSS.escape(journalId) + '"]');
      link?.focus({ preventScroll: true });
      if (link && (link.getBoundingClientRect().top < 64 || link.getBoundingClientRect().bottom > window.innerHeight)) {
        link.scrollIntoView({ block: "center" });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [selectedJournal, currentEditionId]);

  // For Favorites view - get all favorite journal IDs first
  const needsFavoritesData = view === "favorites" || selectedJournalList !== null;

  const allFavoritesQuery = useMemoFirebase(
      () =>
        user && firestore && needsFavoritesData
          ? query(collection(firestore, `users/${user.uid}/favorite_journals`))
          : null,
      [user, firestore, needsFavoritesData]
  );
  const { data: allFavoriteEntries } = useCollection<FavoriteJournalEntry>(allFavoritesQuery);

  const journalListsQuery = useMemoFirebase(
      () =>
        user && firestore && needsFavoritesData
          ? query(
              collection(firestore, `users/${user.uid}/journal_lists`),
              orderBy("name", "asc")
            )
          : null,
      [user, firestore, needsFavoritesData]
  );
  const { data: journalLists, isLoading: isLoadingLists } = useCollection<JournalList>(journalListsQuery);

  // For Browse view
  const journalsForCategory = useMemo(() => {
    if (!selectedCategory) return [];

    return journals
      .flatMap(journal => {
        const assignments = getJcrCategoryAssignments(journal.jcrCategories, selectedCategory, selectedQuartile);
        return assignments.length ? [{ journal, rank: getBestRankShare(assignments) }] : [];
      })
      .sort((a, b) => a.rank - b.rank ||
        (Number(b.journal.impactFactor) || 0) - (Number(a.journal.impactFactor) || 0))
      .map(({ journal }) => journal);
  }, [journals, selectedCategory, selectedQuartile]);

  // For Favorites list view
  const favoriteJournalIdsInList = useMemo(() => {
    if (!selectedJournalList || !allFavoriteEntries) return [];
    return allFavoriteEntries
      .filter(fav => fav.listId === selectedJournalList.id)
      .map(fav => fav.journalId);
  }, [selectedJournalList, allFavoriteEntries]);

  const journalsForList = useMemo(() => {
    return favoriteJournalIdsInList
      .map(id => journalMap.get(id))
      .filter((j): j is Journal => !!j)
      .sort((a, b) => {
        const factorA = typeof a.impactFactor === 'number' ? a.impactFactor : 0;
        const factorB = typeof b.impactFactor === 'number' ? b.impactFactor : 0;
        return factorB - factorA;
      });
  }, [favoriteJournalIdsInList, journalMap]);

  const unavailableFavoriteCount = selectedJournalList
    ? Math.max(0, favoriteJournalIdsInList.length - journalsForList.length)
    : 0;

  const journalsToDisplay = selectedJournalList ? journalsForList : journalsForCategory;

  const paginatedJournals = useMemo(() => {
    const startIndex = (currentPage - 1) * JOURNALS_PER_PAGE;
    return journalsToDisplay.slice(
      startIndex,
      startIndex + JOURNALS_PER_PAGE
    );
  }, [journalsToDisplay, currentPage]);

  const totalPages = Math.ceil(journalsToDisplay.length / JOURNALS_PER_PAGE);

  const handleCategorySelect = (category: string, quartile?: JcrQuartile) => {
    setView("categories");
    setCategorySelection({ name: category, quartile });
    setCurrentPage(1);
    setJournalHistory([]);
    setSelectedJournalList(null);
    setIsEditing(false);
    setSelectedJournals(new Set());
    window.scrollTo(0, 0);
    requestAnimationFrame(() => categoryHeadingRef.current?.focus({ preventScroll: true }));
  };
  
  const handleJournalListSelect = (list: WithId<JournalList>) => {
    setSelectedJournalList(list);
    setCategorySelection(null);
    setCurrentPage(1);
    setJournalHistory([]);
    setIsEditing(false);
    setSelectedJournals(new Set());
  }

  const handleJournalSelect = (journal: Journal) => {
    if (isEditing) {
        handleSelectionChange(getPrimaryIssn(journal.issn), !selectedJournals.has(getPrimaryIssn(journal.issn)));
    } else {
        listScroll.current = {
          editionId: currentEditionId, top: window.scrollY,
          journalId: getPrimaryIssn(journal.issn), returning: false,
        };
        setJournalHistory([journal]);
    }
  };

  const handleJournalSelectByName = useCallback(
    (journalName: string) => {
      const journal = journals.find((j) => j.journalName === journalName);
      if (journal) {
        setJournalHistory(prev => [...prev, journal]);
        window.scrollTo(0, 0);
      }
    },
    [journals]
  );

  const handleBackToList = () => {
    setCategorySelection(null);
    setJournalHistory([]);
    setSelectedJournalList(null);
    setIsEditing(false);
    setSelectedJournals(new Set());
  };

  const handleBackFromDetail = () => {
    if (journalHistory.length > 1) {
        setJournalHistory(prev => prev.slice(0, -1));
    } else {
        if (listScroll.current) listScroll.current.returning = true;
        setJournalHistory([]);
    }
  };

  const handlePageChange = (page: number) => {
    if (page >= 1 && page <= totalPages) {
      setCurrentPage(page);
      window.scrollTo(0, 0);
    }
  };
  
  const handleViewChange = (newView: 'search' | 'categories' | 'favorites' | 'about') => {
    setView(newView);
    setCategorySelection(null);
    setJournalHistory([]);
    setSelectedJournalList(null);
    listScroll.current = null;
    setSearchTerm("");
    setCurrentPage(1);
    setMobileMenuOpen(false);
    setIsEditing(false);
    setSelectedJournals(new Set());
  }

  const handleExport = () => {
    const isExportingSelection = isEditing && selectedJournals.size > 0;
    const journalsForExport = isExportingSelection
      ? journalsToDisplay.filter(j => selectedJournals.has(getPrimaryIssn(j.issn)))
      : journalsToDisplay;

    if (journalsForExport.length === 0) return;

    const name = selectedJournalList?.name ?? (selectedCategory
      ? ["Category", selectedCategory, selectedQuartile].filter(Boolean).join("-")
      : "journal-list");
    const filename = journalCsvFilename((isExportingSelection ? "Selected-" : "") + name, editionLabel);

    const exportTable = buildJournalExportTable(journalsForExport, {
      hasPartition,
      partitionHeader: exportPartitionHeader,
      editionLabel,
      includeListName: !!selectedJournalList,
      listName: selectedJournalList?.name,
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
      const allJournalIds = new Set(journalsToDisplay.map(j => getPrimaryIssn(j.issn)));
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

  const handleDeleteSelected = () => {
    if (!user || !firestore || !selectedJournalList) return;

    const journalIdsToDelete = Array.from(selectedJournals);
    const deleteCount = journalIdsToDelete.length;

    setIsDeleteDialogOpen(false);
    setSelectedJournals(new Set());
    setIsEditing(false);

    const performDelete = async () => {
        const listIdToRemove = selectedJournalList?.id;

        if (!listIdToRemove) {
            console.error("No list selected for deletion.");
            return;
        }

        try {
            const batch = new ChunkedWriteBatch(firestore);
            const favoritesColRef = collection(firestore, `users/${user.uid}/favorite_journals`);
            
            for (let i = 0; i < journalIdsToDelete.length; i += 30) {
                const chunk = journalIdsToDelete.slice(i, i + 30);
                
                const q = query(favoritesColRef, where('listId', '==', listIdToRemove), where('journalId', 'in', chunk));

                const snapshot = await getDocs(q);
                for (const docSnap of snapshot.docs) {
                   await batch.delete(docSnap.ref);
                }
            }

            await batch.commit();

            const successDescription = deleteCount === 1
                ? t('batchEdit.remove.successDescription_one')
                : t('batchEdit.remove.successDescription_other', {count: deleteCount});
            
            toast({
                title: t('batchEdit.remove.successTitle'),
                description: successDescription,
            });

        } catch(e) {
            console.error("Error deleting journals: ", e);
            toast({
                variant: "destructive",
                title: t('batchEdit.remove.errorTitle'),
                description: t('batchEdit.remove.errorDescription')
            });
        }
    };
    
    performDelete();
  }
  
  const isAllSelected = journalsToDisplay.length > 0 && selectedJournals.size === journalsToDisplay.length;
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

  const renderListHeader = () => {
    return (
        <div className="mb-4 flex items-start gap-3">
            <Button variant="outline" size="icon" className="shrink-0" onClick={handleBackToList} aria-label={t("journal.back")}>
                <ArrowLeft className="h-4 w-4" />
            </Button>
            <div className="flex min-h-10 min-w-0 flex-1 items-center gap-2">
                {selectedJournalList && <Folder aria-hidden="true" className="h-5 w-5 shrink-0 text-primary" />}
                <h2
                  ref={selectedCategory ? categoryHeadingRef : undefined}
                  tabIndex={selectedCategory ? -1 : undefined}
                  className="min-w-0 scroll-mt-24 font-headline text-xl font-bold leading-snug tracking-tight [overflow-wrap:anywhere] md:text-2xl"
                >
                  {selectedJournalList?.name || (selectedCategory && getMajorCategoryName(selectedCategory, locale))}
                  {selectedQuartile && " · " + selectedQuartile}
                </h2>
            </div>
        </div>
    )
  };

  const renderActionToolbar = () => {
    const isFavoritesView = !!selectedJournalList;
    const canEdit = user;
    const canShare = isFavoritesView && user && favoriteJournalIdsInList.length > 0;
    const canShowListActions = journalsToDisplay.length > 0;

    if (!canShowListActions && !canShare) return null;

    return (
      <div className="mb-3 flex flex-wrap items-center justify-end gap-2 [&_button>svg]:mr-0">
          {canShowListActions && isEditing && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mr-auto">
                  <div className="flex items-center gap-2">
                      <Checkbox
                          id="select-page"
                          checked={selectPageCheckboxState}
                          onCheckedChange={handleSelectPage}
                      />
                      <label htmlFor="select-page" className="text-sm font-medium">
                          {t('batchEdit.selectPage', { count: paginatedJournals.length })}
                      </label>
                  </div>
                  <div className="flex items-center gap-2">
                      <Checkbox
                          id="select-all"
                          checked={selectAllCheckboxState}
                          onCheckedChange={handleSelectAll}
                      />
                      <label htmlFor="select-all" className="text-sm font-medium">
                          {t('batchEdit.selectAllInList', { count: journalsToDisplay.length })}
                      </label>
                  </div>
              </div>
          )}
          {canShowListActions && canEdit && (
              <Button variant="outline" onClick={toggleEditing}>
                  {isEditing ? <X className="mr-2 h-4 w-4" /> : <Pencil className="mr-2 h-4 w-4" />}
                  {isEditing ? t('common.cancel') : (isFavoritesView ? t('batchEdit.button') : t('batchEdit.favorite.editButton'))}
              </Button>
          )}
          {canShare && (
              <Button variant="outline" onClick={() => setIsShareDialogOpen(true)}>
                  <Share2 className="mr-2 h-4 w-4" />
                  {t('share.create.button')}
              </Button>
          )}
          {canShowListActions && (
          <Button variant="outline" onClick={handleExport} disabled={journalsToDisplay.length === 0}>
              <Download className="mr-2 h-4 w-4" />
              {t('common.exportCsv')}
          </Button>
          )}
      </div>
    )
  };

  const renderContent = () => {
    switch (view) {
      case "search":
        return (
          <SearchPage
            key={currentEditionId}
            journals={journals}
            onJournalSelect={handleJournalSelect}
            searchTerm={searchTerm}
            setSearchTerm={setSearchTerm}
            currentPage={currentPage}
            setCurrentPage={setCurrentPage}
          />
        );
      case "favorites":
      case "categories":
        if (selectedJournalList || selectedCategory) {
          return (
            <div className="animate-in fade-in-50 duration-300">
              {renderListHeader()}
              {selectedJournalList && unavailableFavoriteCount > 0 && (
                <Alert className="mb-6">
                  <AlertDescription>
                    {journalsForList.length === 0
                      ? t('favorites.unavailableInEditionOnly')
                      : t('favorites.unavailableInEdition', { count: unavailableFavoriteCount })}
                  </AlertDescription>
                </Alert>
              )}
              <div className="mb-3">
                <CategoryStats journals={journalsToDisplay} category={selectedCategory} quartile={selectedQuartile} collapsible defaultOpen={false} />
              </div>
              {renderActionToolbar()}
              {paginatedJournals.length > 0 ? (
                <JournalResults>
                  {paginatedJournals.map((journal) => {
                    const journalId = getPrimaryIssn(journal.issn);
                    return (
                        <JournalListItem
                          key={journal.issn}
                          journal={journal}
                          category={selectedCategory}
                          quartile={selectedQuartile}
                          onClick={() => handleJournalSelect(journal)}
                          isEditing={isEditing}
                          isSelected={selectedJournals.has(journalId)}
                          onSelectionChange={(selected) => handleSelectionChange(journalId, selected)}
                        />
                    );
                  })}
                </JournalResults>
              ) : (
                <div className="text-center py-10">
                  <p className="text-muted-foreground">
                    {unavailableFavoriteCount > 0
                      ? t('favorites.unavailableInEditionOnly')
                      : selectedQuartile
                        ? t('categories.noJournalsInQuartile', { quartile: selectedQuartile })
                        : t('favorites.listEmpty')}
                  </p>
                </div>
              )}
              <JournalPagination page={currentPage} total={totalPages} onChange={handlePageChange} />
            </div>
          );
        }
        // Fallback to specific view content if no list/category is selected
        if (view === 'favorites') {
          return <FavoritesContent 
                  allFavorites={allFavoriteEntries} 
                  journalLists={journalLists}
                  isLoadingLists={isLoadingLists}
                  onJournalListSelect={handleJournalListSelect} 
                  onFindJournalsClick={() => handleViewChange('search')}
                  onLoginClick={() => setIsLoginDialogOpen(true)}
                  journals={journals}
                />;
        } else { // categories
          return (
            <div className="animate-in fade-in-50 duration-300 space-y-5">
              <CategoryStats journals={journals} collapsible defaultOpen={false} />
              {hasPartition ? (
                <>
                  <CategoryBrowse
                    categories={sortedCategories}
                    onCategorySelect={handleCategorySelect}
                  />
                </>
              ) : (
                <div className="rounded-lg border border-dashed border-border/70 bg-muted/20 p-8 text-center">
                  <p className="text-muted-foreground">{t("edition.jcrOnlyBrowseUnavailable")}</p>
                </div>
              )}
            </div>
          );
        }
      case "about":
        return <AboutPage />;
      default:
        return null;
    }
  };

  const navViewItems: { id: 'search' | 'categories' | 'favorites' | 'about'; labelKey: string; icon: React.ElementType }[] = [
    { id: 'search', labelKey: 'nav.search', icon: SearchIcon },
    { id: 'categories', labelKey: 'nav.browse', icon: BookOpen },
    { id: 'favorites', labelKey: 'nav.favorites', icon: Star },
    { id: 'about', labelKey: 'nav.about', icon: Info },
  ];

  const navItems = (
    <>
      {navViewItems.map(({ id, labelKey, icon: Icon }) => (
        <Button
          key={id}
          onClick={() => handleViewChange(id)}
          aria-current={view === id ? "page" : undefined}
          variant="ghost"
          className={cn(
            "h-11 w-full justify-start gap-3 rounded-lg px-3 text-base transition-colors",
            view === id
              ? "bg-muted font-semibold text-primary"
              : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
          )}
        >
          <Icon aria-hidden="true" className="shrink-0" />
          {t(labelKey)}
        </Button>
      ))}
    </>
  );

  const desktopNavItems = (
    <nav className="hidden min-[820px]:flex items-center gap-2">
      {navViewItems.map(({ id, labelKey, icon: Icon }) => (
        <button
          key={id}
          type="button"
          onClick={() => handleViewChange(id)}
          aria-current={view === id ? "page" : undefined}
          className={cn(
            "inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring",
            view === id
              ? "bg-primary/10 font-semibold text-primary"
              : "text-muted-foreground hover:bg-muted hover:text-foreground"
          )}
        >
          <Icon aria-hidden="true" className="hidden h-4 w-4 min-[900px]:block" />
          {t(labelKey)}
        </button>
      ))}
    </nav>
  );

  const BatchActionBottomBar = () => {
    if (!isEditing || !user || selectedJournals.size === 0) return null;
    
    const isFavoritesView = !!selectedJournalList;
    const isBrowseView = view === 'categories' && selectedCategory;
    const journalsToProcess = journalsToDisplay.filter(j => selectedJournals.has(getPrimaryIssn(j.issn)));
    
    const getDeleteDialogTitle = () => {
        if (selectedJournals.size === 1) {
            return t('batchEdit.remove.confirmTitle_one');
        }
        return t('batchEdit.remove.confirmTitle_other', {count: selectedJournals.size});
    };

    const handleBatchSuccess = () => {
      setSelectedJournals(new Set());
      setIsEditing(false);
    };

    const getBatchAddDialog = () => (
      <AddToFavoritesDialog
        open={isAddToFavoritesOpen}
        onOpenChange={setIsAddToFavoritesOpen}
        journal={journalsToProcess[0]}
        mode='add'
        batchJournals={journalsToProcess}
        onSuccess={handleBatchSuccess}
      />
    );
    
    const getBatchMoveDialog = () => (
      <AddToFavoritesDialog
        open={isMoveDialogOpen}
        onOpenChange={setIsMoveDialogOpen}
        journal={journalsToProcess[0]}
        mode='move'
        batchJournals={journalsToProcess}
        currentListId={selectedJournalList?.id}
        onSuccess={handleBatchSuccess}
      />
    );

    const getBatchDeleteDialog = () => {
        const title = selectedJournals.size === 1 ? t('batchEdit.remove.confirmTitle_one') : t('batchEdit.remove.confirmTitle_other', {count: selectedJournals.size});
        return (
            <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>{title}</AlertDialogTitle>
                        <AlertDialogDescription>
                        {t('batchEdit.remove.confirmDescription', { listName: selectedJournalList?.name ?? '' })}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
                        <AlertDialogAction onClick={handleDeleteSelected} className="bg-destructive hover:bg-destructive/90">
                        {t('batchEdit.remove.button')}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        );
    }


    return (
      <div className="fixed bottom-0 left-0 right-0 z-50 p-4 animate-in slide-in-from-bottom-12 duration-300">
        <div className="max-w-xl mx-auto">
          <Card className="shadow-2xl ring-1 ring-border/50 backdrop-blur-sm bg-card/95">
            <CardContent className="p-3 flex items-center justify-between">
              <span className="text-sm font-medium">
                {t('batchEdit.selected', { count: selectedJournals.size })}
              </span>
              <div className="flex items-center gap-2">
                {isFavoritesView && (
                    <Button variant="outline" size="sm" onClick={() => setIsAddToFavoritesOpen(true)}>
                        <Heart className="mr-2 h-4 w-4" />
                        {t('batchEdit.add.button')}
                    </Button>
                )}
                {isFavoritesView && (
                    <Button variant="outline" size="sm" onClick={() => setIsMoveDialogOpen(true)}>
                        <FolderSync className="mr-2 h-4 w-4" />
                        {t('batchEdit.move.button')}
                    </Button>
                )}
                {isBrowseView && (
                    <Button variant="outline" size="sm" onClick={() => setIsAddToFavoritesOpen(true)}>
                        <Heart className="mr-2 h-4 w-4" />
                        {t('batchEdit.add.button')}
                    </Button>
                )}
                {isFavoritesView && (
                    <Button variant="destructive" size="sm" onClick={() => setIsDeleteDialogOpen(true)}>
                        <Trash2 className="mr-2 h-4 w-4" />
                        {t('batchEdit.remove.button')}
                    </Button>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
        
        {isMoveDialogOpen && isFavoritesView && getBatchMoveDialog()}
        {isAddToFavoritesOpen && (isBrowseView || isFavoritesView) && getBatchAddDialog()}
        {isDeleteDialogOpen && isFavoritesView && getBatchDeleteDialog()}
      </div>
    );
  };


  return (
    <>
      <div className="page-shell flex min-h-screen flex-col">
        <header className="sticky top-0 z-40 border-b border-border/60 bg-background/80 backdrop-blur-md supports-[backdrop-filter]:bg-background/70 shadow-sm">
          <div className="flex h-16 items-center justify-between">
            <div className="flex min-w-0 items-center gap-4">
              <Link href="/" aria-label="JQI" className="flex items-center rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring max-[359px]:[&>span>span:last-child]:hidden">
                <AjiLogo />
              </Link>
              {desktopNavItems}
            </div>

            <div className="flex shrink-0 items-center justify-end gap-2">
              <EditionSwitcher className="w-[106px] gap-1 px-1.5 [&>svg:first-child]:hidden min-[370px]:w-[132px] min-[370px]:[&>svg:first-child]:block min-[820px]:w-[158px]" />
              <UserAvatar onLoginClick={() => setIsLoginDialogOpen(true)} />
              <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
                <SheetTrigger asChild>
                  <Button variant="outline" size="icon" className="min-[820px]:hidden" aria-label={t("nav.openMenu")}>
                    <Menu className="h-5 w-5" />
                  </Button>
                </SheetTrigger>
                <SheetContent side="right" hideClose className="journal-navigation-sheet w-[min(72vw,248px)] max-w-[248px] rounded-l-2xl p-5 flex flex-col justify-between overflow-y-auto">
                  <div className="flex flex-col gap-4">
                    <SheetHeader className="text-left pb-3 border-b flex flex-row items-center justify-between space-y-0">
                      <SheetTitle className="text-base font-semibold flex items-center gap-2">
                        <AjiLogo />
                      </SheetTitle>
                      <SheetClose asChild>
                        <Button variant="outline" size="icon" aria-label={t("nav.closeMenu")}>
                          <X className="h-5 w-5" />
                        </Button>
                      </SheetClose>
                      <SheetDescription className="sr-only">
                        {t("nav.navigation")}
                      </SheetDescription>
                    </SheetHeader>

                    {/* Edition Switcher */}
                    <div className="flex flex-col gap-1.5">
                      <span className="text-xs font-medium text-muted-foreground">{t("nav.edition")}</span>
                      <EditionSwitcher className="w-full" />
                    </div>

                    {/* Navigation Items */}
                    <div className="flex flex-col gap-1.5 pt-1">
                      <span className="text-xs font-medium text-muted-foreground">{t("nav.navigation")}</span>
                      <div className="flex flex-col gap-2">
                        {navItems}
                      </div>
                    </div>
                  </div>
                </SheetContent>
              </Sheet>
            </div>
          </div>
        </header>
        <div className="flex-grow pb-24">
          <div className="py-5 md:py-6">
              {selectedJournal ? (
                <JournalDetail
                  key={`${currentEditionId}-${getPrimaryIssn(selectedJournal.issn)}`}
                  journal={selectedJournal}
                  onBack={handleBackFromDetail}
                  onJournalSelect={handleJournalSelectByName}
                  onCategorySelect={handleCategorySelect}
                  isHistoryRoot={journalHistory.length <= 1}
                  onLoginClick={() => setIsLoginDialogOpen(true)}
                />
              ) : (
                renderContent()
              )}
          </div>
        </div>
        <footer className="border-t py-4 text-center text-sm text-muted-foreground">
          © 2025-2026 Jing Wang. All Rights Reserved.
        </footer>
      </div>
      {!selectedJournal && <BatchActionBottomBar />}
      {selectedJournalList && (
        <ShareListDialog
          open={isShareDialogOpen}
          onOpenChange={setIsShareDialogOpen}
          listName={selectedJournalList.name}
          journalIds={favoriteJournalIdsInList}
          sourceEditionId={currentEditionId}
          sourceEditionLabel={getEditionDisplayLabel(currentEdition)}
        />
      )}
      <LoginDialog open={isLoginDialogOpen} onOpenChange={setIsLoginDialogOpen} />
    </>
  );
}
