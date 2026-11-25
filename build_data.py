"""Migrate the AJI Editions snapshots into JQI's JCR edition dataset."""
import argparse
import csv
import gzip
import io
import json
import re
from datetime import datetime, timezone
from pathlib import Path
from tempfile import NamedTemporaryFile
from urllib.parse import quote
from urllib.request import urlopen

from scripts.journal_names import apply_journal_display_names

ROOT = Path(__file__).resolve().parent
SOURCE_COMMIT = "1e537a2717b81e6595b70c493d86adf2c4612934"
SOURCE_DIRECTORY = quote("中科院分区表及JCR原始数据文件")
SOURCE_URL = f"https://raw.githubusercontent.com/hitfyd/ShowJCR/{SOURCE_COMMIT}/{SOURCE_DIRECTORY}"
HISTORY_COMMIT = "532c877f8424ccefe8e8dfc4a2ccd363259febc4"
HISTORY_FILE = "journal_jcr_2025.csv"
HISTORY_URL = f"https://raw.githubusercontent.com/lcpmgh/Journal/{HISTORY_COMMIT}/{HISTORY_FILE}"
HISTORY_YEARS = range(2020, 2025)
REMOVED_FIELDS = {"majorCategory", "majorCategoryPartition", "minorCategories", "top", "authorityJournal"}
QUARTILES = {"Q1", "Q2", "Q3", "Q4"}


def read_jcr(metric_year):
    with urlopen(f"{SOURCE_URL}/JCR{metric_year}-UTF8.csv", timeout=30) as response:
        with io.TextIOWrapper(response, encoding="utf-8-sig", newline="") as stream:
            return [{key.strip(): value.strip() for key, value in row.items()}
                    for row in csv.DictReader(stream)]


def identifiers(issn):
    return {entry.upper() for entry in re.findall(r"\d{4}-\d{3}[\dXx]", issn)
            if entry != "0000-0000"}


def issn_for(row):
    print_issn = row["ISSN"]
    electronic_issn = row.get("EISSN", row.get("eISSN", ""))
    return "/".join("" if part == "N/A" else part for part in (print_issn, electronic_issn))


def key_for(name):
    return " ".join(name.casefold().split())


def index_records(records, identity):
    by_issn, by_name = {}, {}
    for record in records:
        name, issn = identity(record)
        for serial in identifiers(issn):
            by_issn.setdefault(serial, []).append(record)
        by_name.setdefault(key_for(name), []).append(record)
    return by_issn, by_name


def match(index, name, issn):
    by_issn, by_name = index
    choices = {id(row): row for serial in identifiers(issn) for row in by_issn.get(serial, [])}
    if not choices:
        candidates = by_name.get(key_for(name), [])
        return candidates[0] if len(candidates) == 1 else None
    if len(choices) == 1:
        return next(iter(choices.values()))
    named = [row for row in by_name.get(key_for(name), []) if id(row) in choices]
    return named[0] if len(named) == 1 else None


def category_record(name, quartile, rank):
    return {
        "name": name,
        "quartile": quartile if quartile in QUARTILES else None,
        "rank": rank if re.fullmatch(r"\d+/\d+", rank) else None,
    }


def categories_for(row, metric_year):
    if metric_year == 2025:
        return [
            category_record(row[f"Category_{index}"], row[f"IF Quartile(2025)_{index}"],
                            row[f"IF Rank(2025)_{index}"])
            for index in range(1, 7) if row[f"Category_{index}"]
        ]

    names = {re.sub(r"\s*\((?:SCIE|SSCI|AHCI|ESCI)(?:,\s*(?:SCIE|SSCI|AHCI|ESCI))*\)$", "", name).strip()
             for name in row["Category"].split(";")} - {"", "N/A", "NONE"}
    rank_field = "IF Rank(2024)" if metric_year == 2024 else "Category Rank(2023)"
    # A single reported quartile may apply to only one of several categories.
    return [
        category_record(name, row[f"IF Quartile({metric_year})"] if len(names) == 1 else "",
                        row[rank_field] if len(names) == 1 else "")
        for name in sorted(names)
    ]


def historical_category(row, metric_year):
    name = row["Category"]
    if metric_year <= 2022:
        name = f'{name} ({row["Edition"]})'
    quartile = row["JIF_Q"]
    # The metric-year 2024 export interchanges the JIF rank and 5-year JIF columns.
    rank = row["JIF_5yr"] if metric_year == 2024 else row["JIF_R"]
    parsed = re.fullmatch(r"([1-9]\d*)/([1-9]\d*)", rank)
    if parsed and quartile in QUARTILES:
        position, total = map(int, parsed.groups())
        if position <= total and quartile == f"Q{(4 * position + total - 1) // total}":
            return category_record(name, quartile, rank)
    return category_record(name, "", "")


def parse_rank_history(stream):
    journals_by_year = {year: {} for year in HISTORY_YEARS}
    reader = csv.DictReader(stream)
    required = {"Year", "Name", "ISSN_P", "ISSN_E", "Category", "Edition",
                "JIF", "JIF_Q", "JIF_R", "JIF_5yr"}
    if not required.issubset(reader.fieldnames or []):
        raise ValueError("Historical JCR source is missing required columns.")
    for row in reader:
        year = int(row["Year"])
        if year not in journals_by_year:
            continue
        name = row["Name"].strip()
        issn = "/".join(row[key].strip() for key in ("ISSN_P", "ISSN_E"))
        if not name or not row["Category"].strip():
            continue
        key = (name, issn)
        journal = journals_by_year[year].setdefault(key, {
            "name": name, "issn": issn, "impactFactor": row["JIF"].strip(),
            "indices": set(), "categories": {},
        })
        if journal["impactFactor"] != row["JIF"].strip():
            raise ValueError(f"Conflicting source JIFs for {name} ({year}).")
        journal["indices"].update(row["Edition"].split("/"))
        category = historical_category(row, year)
        existing = journal["categories"].setdefault(category["name"], category)
        if existing != category:
            raise ValueError(f'Conflicting JIF ranks for {name} ({year}): {category["name"]}')
    for year, journals in journals_by_year.items():
        if not any(category["rank"] for journal in journals.values()
                   for category in journal["categories"].values()):
            raise ValueError(f"Historical JCR source has no valid ranks for metric year {year}.")
    return journals_by_year


def load_rank_history(csv_path):
    if csv_path:
        with csv_path.open(encoding="utf-8-sig", newline="") as stream:
            return parse_rank_history(stream)
    with urlopen(HISTORY_URL, timeout=30) as response:
        with io.TextIOWrapper(response, encoding="utf-8-sig", newline="") as stream:
            return parse_rank_history(stream)


def match_history(index, name, issn):
    by_issn, by_name = index
    serials = identifiers(issn)
    candidates = {id(row): row for serial in serials for row in by_issn.get(serial, [])}
    if len(candidates) == 1:
        return next(iter(candidates.values()))
    matches = by_name.get(key_for(name), [])
    if candidates:
        matches = [row for row in matches if id(row) in candidates]
    elif serials:
        matches = [row for row in matches if not identifiers(row["issn"])]
    return matches[0] if len(matches) == 1 else None


def add_history_rows(previous, historical, showjcr, metric_year):
    lookup = index_records(historical.values(), lambda row: (row["name"], row["issn"]))
    previous_lookup = index_records(previous, lambda row: (row["journalName"], row["issn"]))
    showjcr_lookup = index_records(showjcr, lambda row: (row["Journal"], issn_for(row)))
    migrated = []
    for journal in previous:
        name, issn = journal["journalName"], journal["issn"]
        old_source = match(showjcr_lookup, name, issn)
        categories = {row["name"]: row for row in categories_for(old_source, metric_year)} if old_source else {}
        match_result = match_history(lookup, name, issn)
        if match_result:
            categories.update(match_result["categories"])
        migrated.append({**trim_old_record(journal),
                         "jcrCategories": sorted(categories.values(), key=lambda entry: entry["name"])})

    # Append additional ranked journals with usable ISSNs and no conflicting existing identity.
    appended_issns = set()
    for journal in historical.values():
        name, issn = journal["name"], journal["issn"]
        serials = identifiers(issn)
        if (not serials or serials & appended_issns or any(serial in previous_lookup[0] for serial in serials)
                or key_for(name) in previous_lookup[1]
                or any(len(lookup[0][serial]) != 1 for serial in serials)):
            continue
        categories = sorted(journal["categories"].values(), key=lambda entry: entry["name"])
        if not any(category["rank"] for category in categories):
            continue
        jif = journal["impactFactor"]
        impact_factor = "<0.1" if metric_year >= 2022 and jif == "0.09" else jif
        migrated.append({
            "journalName": name, "year": metric_year, "issn": issn, "review": "",
            "oaj": "", "openAccess": "", "webOfScience": "/".join(sorted(journal["indices"])),
            "impactFactor": impact_factor, "annotation": "", "jcrCategories": categories,
        })
        appended_issns.update(serials)
    return migrated


def trim_old_record(journal):
    return {key: value for key, value in journal.items() if key not in REMOVED_FIELDS}


def add_latest_rows(raw, previous_latest, previous_metadata):
    legacy = index_records(previous_latest, lambda row: (row["journalName"], row["issn"]))
    metadata = index_records(previous_metadata, lambda row: (row["journalName"], row["issn"]))
    migrated, seen = [], set()
    for row in raw:
        serial, name = issn_for(row), row["Journal"]
        existing = match(legacy, name, serial)
        inherited = match(metadata, name, serial)
        journal = {
            "journalName": name, "year": 2025, "issn": serial, "review": "",
            "oaj": "", "openAccess": "", "webOfScience": row["Web of Science"],
            "impactFactor": row["IF(2025)"], "annotation": "",
        }
        if existing:
            seen.add(id(existing))
            journal.update(trim_old_record(existing))
        if inherited:
            # The old impact-factor-only version filled these fields with placeholders.
            for field in ("review", "oaj", "openAccess"):
                journal[field] = inherited[field]
        else:
            for field in ("review", "oaj", "openAccess"):
                journal[field] = ""
        journal["jcrCategories"] = categories_for(row, 2025)
        migrated.append(journal)
    for journal in previous_latest:
        if id(journal) not in seen:
            migrated.append({**trim_old_record(journal), "openAccess": "", "review": "",
                             "oaj": "", "jcrCategories": []})
    return migrated


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("aji_editions", type=Path, help="Existing AJI Editions editions.json.gz")
    parser.add_argument("--historical-csv", type=Path, help="Local copy of the pinned historical JCR CSV")
    args = parser.parse_args()
    with gzip.open(args.aji_editions, "rt", encoding="utf-8") as stream:
        original = json.load(stream)

    raw = {year: read_jcr(year) for year in (2025, 2024, 2023)}
    historical = load_rank_history(args.historical_csv)
    previous_metadata = next(edition["journals"] for edition in original["editions"]
                             if edition["impactFactorYear"] == 2024)
    editions = []
    for old in original["editions"]:
        year = old["impactFactorYear"]
        release = year + 1
        if year == 2025:
            records = add_latest_rows(raw[year], old["journals"], previous_metadata)
        else:
            records = add_history_rows(old["journals"], historical[year], raw.get(year, []), year)

        label = {"zh": f"JCR {release}", "en": f"JCR {release}"}
        edition = {
            "id": f"jcr-{release}", "label": label, "shortLabel": label,
            "version": "1.0", "partitionYear": release,
            "partitionType": "jcr",
            "partitionReleaseDate": old["impactFactorReleaseDate"],
            "impactFactorYear": year, "impactFactorReleaseDate": old["impactFactorReleaseDate"],
            "source": {
                "impactFactor": old["source"]["impactFactor"],
                "categoryRanking": f"lcpmgh/Journal@{HISTORY_COMMIT}/{HISTORY_FILE}" if year in historical
                    else f"hitfyd/ShowJCR@{SOURCE_COMMIT}/JCR{year}-UTF8.csv",
            },
            "generatedAt": old["generatedAt"], "journalCount": len(records), "journals": records,
        }
        editions.append(edition)
        matched = sum(bool(journal["jcrCategories"]) for journal in records)
        ranked = sum(any(entry["quartile"] for entry in journal["jcrCategories"]) for journal in records)
        print(f"JCR {release}: {len(records):,} journals, {matched:,} with categories, {ranked:,} with quartiles.")

    identities, renamed, ambiguous = apply_journal_display_names(editions)
    print(f"Display names: {identities:,} journal identities; {renamed:,} updated annual rows; "
          f"{ambiguous:,} ambiguous ISSNs excluded from automatic linking.")

    output = ROOT / "src" / "data" / "editions" / "editions.json.gz"
    output.parent.mkdir(exist_ok=True)
    result = {**original, "editions": editions, "defaultEditionId": "jcr-2026",
              "generatedAt": datetime.now(timezone.utc).isoformat()}
    with NamedTemporaryFile(dir=output.parent, delete=False) as stream:
        temporary = Path(stream.name)
        with gzip.GzipFile(fileobj=stream, mode="wb", mtime=0) as zipped:
            zipped.write(json.dumps(result, ensure_ascii=False, separators=(",", ":")).encode())
    temporary.replace(output)


if __name__ == "__main__":
    main()
