export type JcrQuartile = "Q1" | "Q2" | "Q3" | "Q4";

export type JcrCategory = {
  name: string;
  quartile: JcrQuartile | null;
  rank: string | null;
};

export type Journal = {
  journalName: string;
  displayName?: string;
  nameAliases?: string[];
  year: number;
  issn: string;
  review: string;
  oaj: string;
  openAccess: string;
  webOfScience: string;
  impactFactor: number | string;
  annotation: string;
  jcrCategories: JcrCategory[];
};

export type JournalDataset = {
  id: string;
  label: { zh: string; en: string };
  shortLabel: { zh: string; en: string };
  version: string;
  partitionYear: number;
  partitionType: "jcr" | "jcr-only";
  partitionReleaseDate: string;
  impactFactorYear: number;
  impactFactorReleaseDate: string;
  source: {
    impactFactor: string;
    categoryRanking?: string;
  };
  generatedAt: string;
  journalCount: number;
  journals: Journal[];
};

export type EditionMetadata = Omit<JournalDataset, "journals">;
export type DataAsset = { sha256: string; url: string };
export type EditionShard = { edition: JournalDataset; historyIssns: string[] };

export type EditionsManifest = {
  schemaVersion: 1;
  sha256: string;
  url: string;
  // Keep the complete asset above for clients from earlier deployments.
  collection?: Omit<EditionsCollection, "editions">;
  editions?: (DataAsset & { metadata: EditionMetadata })[];
  history?: { bucketCount: number; assets: Record<string, DataAsset> };
};

export type EditionsCollection = {
  version: string;
  generatedAt: string;
  defaultEditionId: string;
  editions: JournalDataset[];
};
