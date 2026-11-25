"""Assign an edition-independent display name without replacing source titles."""
from collections import defaultdict
import re
import unicodedata

ISSN_PATTERN = re.compile(r"(?<![0-9])\d{4}-\d{3}[0-9X](?![0-9X])")
TITLE_WORDS = re.compile(r"[^\W_]+(?:[’'][^\W_]+)*")
LOWERCASE_WORDS = set(
    "a an and as at but by for in nor of on or per the to via "
    "da das de del della des di do dos du et la las le les los und von y".split()
)
ACRONYMS = set(
    "AAAS AACE ACM ACS AI AIDS AIMS AIP AME APL ASA ASABE ASCE ASME "
    "ASM BMJ BMC BJA BJR BJS CABI CEAS CNS COPD COVID CSR DNA ECS "
    "EJNMMI ELT EPJ ESAIM ESMO EURASIP FEBS GIS HIV HLA ICT IEEJ "
    "IEEE IEICE IET IISE IJCAI INFOR ISME ISPRS JACC JAMA JBI JBJS "
    "JCMS JCO JCTC JMIR JNCI JOM JRS JRSM JTCVS LGBTQ LWT MMWR "
    "MRS NAR NASA NEJM NMR OECD ORL PNAS RSC RNA SAE SIAM SLAS "
    "SPE SPIE SSM STEM TESOL UK USA WHO WTO II III IV VI VII VIII IX XI XII".split()
)
BRANDS = {"PLOS": "PLOS", "NPJ": "npj"}
# Verified by the respective journal or publisher. Each key is a registered ISSN.
DISPLAY_OVERRIDES = {
    "0036-1445": "SIAM Review",
    "0253-4827": "Applied Mathematics and Mechanics (English Edition)",
    "1053-8119": "NeuroImage",
    "1932-6203": "PLOS ONE",
    "2213-1582": "NeuroImage: Clinical",
}


def title_key(name):
    return "".join(char for char in unicodedata.normalize("NFKC", name).casefold() if char.isalnum())


def valid_issns(value):
    serials = set()
    for match in ISSN_PATTERN.finditer(value.upper()):
        serial = match.group()
        if serial == "0000-0000":
            continue
        digits = serial.replace("-", "")
        check_digit = 10 if digits[-1] == "X" else int(digits[-1])
        if (sum(int(digit) * weight for digit, weight in zip(digits, range(8, 1, -1))) + check_digit) % 11 == 0:
            serials.add(serial)
    return serials


def format_uppercase_title(name):
    if not name.isupper():
        return name
    words = list(TITLE_WORDS.finditer(name))
    if not words:
        return name
    first, last = words[0].start(), words[-1].start()

    def format_word(match):
        word = match.group()
        if word in BRANDS:
            return BRANDS[word]
        if word in ACRONYMS or word[0].isdigit():
            return word
        lower = word.lower()
        if match.start() not in (first, last) and lower in LOWERCASE_WORDS:
            return lower
        return lower[0].upper() + lower[1:]

    return TITLE_WORDS.sub(format_word, name)


def apply_journal_display_names(editions):
    records = []
    serial_titles = defaultdict(set)
    for edition in sorted(editions, key=lambda item: item["impactFactorYear"], reverse=True):
        for journal in edition["journals"]:
            name = journal["journalName"].strip()
            serials = valid_issns(journal["issn"])
            key = title_key(name)
            records.append((journal, name, serials, key))
            for serial in serials:
                serial_titles[(edition["id"], serial)].add(key)

    # A source may reuse a serial on distinct records in the same year.
    ambiguous = {serial for (_, serial), titles in serial_titles.items() if len(titles) > 1}
    parents = {}

    def root(serial):
        parents.setdefault(serial, serial)
        while parents[serial] != serial:
            parents[serial] = parents[parents[serial]]
            serial = parents[serial]
        return serial

    for _, _, serials, _ in records:
        usable = sorted(serials - ambiguous)
        if usable:
            first = root(usable[0])
            for serial in usable[1:]:
                parents[root(serial)] = first

    groups = defaultdict(list)
    roots_by_title = defaultdict(set)
    unmatched = []
    for record in records:
        _, _, serials, key = record
        usable = serials - ambiguous
        if not usable:
            unmatched.append(record)
            continue
        identity = root(min(usable))
        roots_by_title[key].add(identity)
        groups[identity].append(record)

    for record in unmatched:
        key = record[3]
        matching = roots_by_title[key]
        identity = next(iter(matching)) if len(matching) == 1 else f"title:{key}"
        groups[identity].append(record)

    changed = 0
    for rows in groups.values():
        _, newest_name, _, newest_key = rows[0]
        serials = set().union(*(row[2] for row in rows)) - ambiguous
        overrides = {DISPLAY_OVERRIDES[serial] for serial in serials if serial in DISPLAY_OVERRIDES}
        if len(overrides) > 1:
            raise ValueError(f"Conflicting publisher titles for {newest_name}")
        natural = next((name for _, name, _, key in rows if key == newest_key and not name.isupper()), newest_name)
        display = next(iter(overrides)) if overrides else format_uppercase_title(natural)
        aliases = {name.casefold(): name for _, name, _, _ in reversed(rows)}
        aliases.pop(display.casefold(), None)
        for journal, name, _, _ in rows:
            journal.pop("displayName", None)
            journal.pop("nameAliases", None)
            if display != journal["journalName"]:
                journal["displayName"] = display
                changed += 1
            other_names = [alias for key, alias in aliases.items() if key != name.casefold()]
            if other_names:
                journal["nameAliases"] = other_names

    return len(groups), changed, len(ambiguous)
