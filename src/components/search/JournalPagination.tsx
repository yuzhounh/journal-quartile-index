"use client";

import { Fragment } from "react";
import {
  Pagination, PaginationContent, PaginationEllipsis, PaginationItem,
  PaginationLink, PaginationNext, PaginationPrevious,
} from "@/components/ui/pagination";
import { useTranslation } from "@/i18n/provider";

type Props = { page: number; total: number; onChange: (page: number) => void };

export default function JournalPagination({ page, total, onChange }: Props) {
  const { t } = useTranslation();
  if (total <= 1) return null;

  // Keep the current page in both the three- and five-page windows at the edges.
  const start = (count: number) => Math.max(1, Math.min(page - Math.floor(count / 2), total - count + 1));
  const small = start(3);
  const medium = start(5);
  const pages = new Set<number>();
  for (let i = 1; i <= Math.min(3, total); i++) {
    pages.add(i);
    pages.add(total - i + 1);
  }
  for (let i = start(7); i <= Math.min(total, start(7) + 6); i++) pages.add(i);
  const numbers = [...pages].sort((a, b) => a - b);

  return (
    <Pagination className="journal-pagination mt-8 flex-col items-center gap-2">
      <p className="text-sm text-muted-foreground md:hidden">
        {t("pagination.total")} {total} {t("pagination.pages")}
      </p>
      <PaginationContent>
        <PaginationItem>
          <PaginationPrevious href="#" aria-label={t("pagination.previous")}
            aria-disabled={page === 1} tabIndex={page === 1 ? -1 : undefined}
            className={page === 1 ? "pointer-events-none opacity-50" : ""}
            onClick={(event) => { event.preventDefault(); if (page > 1) onChange(page - 1); }}
          >{t("pagination.previous")}</PaginationPrevious>
        </PaginationItem>
        {numbers.map((n, index) => (
          <Fragment key={n}>
            {index > 0 && n > numbers[index - 1] + 1 && (
              <PaginationItem className="wide-page"><PaginationEllipsis /></PaginationItem>
            )}
            <PaginationItem className={n >= small && n < small + 3 ? undefined
              : n >= medium && n < medium + 5 ? "medium-page" : "wide-page"}>
              <PaginationLink href="#" isActive={n === page}
                onClick={(event) => { event.preventDefault(); onChange(n); }}
              >{n}</PaginationLink>
            </PaginationItem>
          </Fragment>
        ))}
        <PaginationItem>
          <PaginationNext href="#" aria-label={t("pagination.next")}
            aria-disabled={page === total} tabIndex={page === total ? -1 : undefined}
            className={page === total ? "pointer-events-none opacity-50" : ""}
            onClick={(event) => { event.preventDefault(); if (page < total) onChange(page + 1); }}
          >{t("pagination.next")}</PaginationNext>
        </PaginationItem>
      </PaginationContent>
    </Pagination>
  );
}
