"use client";

import { CalendarRange } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useEdition } from "@/contexts/EditionContext";
import { useTranslation } from "@/i18n/provider";
import { sortEditionsByYearDesc } from "@/data/edition-utils";
import { cn } from "@/lib/utils";

type EditionSwitcherProps = {
  className?: string;
  compact?: boolean;
};

export default function EditionSwitcher({
  className,
  compact = false,
}: EditionSwitcherProps) {
  const { editions, currentEditionId, setEditionId } = useEdition();
  const { locale, t } = useTranslation();
  const sortedEditions = sortEditionsByYearDesc(editions);
  const currentEdition = editions.find((edition) => edition.id === currentEditionId);

  return (
    <Select value={currentEditionId} onValueChange={setEditionId}>
      <SelectTrigger
        className={cn(
          "h-10 gap-1.5 border-border/70 bg-background/80 px-2.5 py-0",
          !className?.includes("w-") && (compact ? "w-[136px]" : "w-[142px] sm:w-[158px]"),
          className
        )}
        aria-label={t("edition.switcherLabel")}
      >
        <CalendarRange className="h-4 w-4 shrink-0 text-muted-foreground" />
        <SelectValue asChild>
          {currentEdition ? (
            <div className="flex min-w-0 flex-1 items-center overflow-hidden text-left text-sm font-medium leading-none">
              {currentEdition.label[locale]}
            </div>
          ) : (
            <span />
          )}
        </SelectValue>
      </SelectTrigger>
      <SelectContent align="end">
        {sortedEditions.map((edition) => (
          <SelectItem
            key={edition.id}
            value={edition.id}
            className="min-h-10 pl-2 pr-2 font-medium [@media(pointer:coarse)]:min-h-11 [&>span:first-child]:hidden"
          >
            {edition.label[locale]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
