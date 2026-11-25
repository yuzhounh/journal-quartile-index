"use client";

import { useEdition } from "@/contexts/EditionContext";
import { editionHasPartition } from "@/data/edition-utils";
import { useTranslation } from "@/i18n/provider";

export function usePartitionTerminology() {
  const { currentEdition } = useEdition();
  const { t } = useTranslation();

  return {
    hasPartition: editionHasPartition(currentEdition),
    partitionShort: t("journal.jcrPartition"),
    partition: t("journal.jcrPartition"),
    description: t("journal.jcrDescription"),
    statsPartitionTitle: t("stats.partitionTitle"),
    browseSubtitle: t("categories.browseSubtitle"),
    exportPartitionHeader: "JCR Categories and Quartiles",
  };
}
