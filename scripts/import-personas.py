"""Reads the Soybomb booking contact lists and writes one merged list of
personas as JSON (stdout). Usage: python personas.py <Booking dir> > out.json
"""
import sys, os, re, json, collections, openpyxl

D = sys.argv[1]

COUNTRY_WORDS = {
    "niederlande": "NL", "rotterdam": "NL", "uden": "NL", "maastricht": "NL",
    "weert": "NL", "italy": "IT", "brügge": "BE", "hasselt": "BE",
    "liege/belgien": "BE", "macedonien": "MK", "tonsberg/norwegen": "NO",
    "finnland": "FI", "genf": "CH", "barcelon": "ES", "barcelona": "ES",
    "hungary": "HU", "http://www.icelandairwaves.is/": "IS",
}
CITY_WORDS = {"rotterdam": "Rotterdam", "uden": "Uden", "maastricht": "Maastricht",
              "weert": "Weert", "brügge": "Brügge", "hasselt": "Hasselt",
              "liege/belgien": "Lüttich", "tonsberg/norwegen": "Tønsberg",
              "genf": "Genf", "barcelon": "Barcelona", "barcelona": "Barcelona"}
CITY_COUNTRY = {"bern": "CH", "baden": "CH", "zürich": "CH", "berlin": "DE", "wien": "AT"}
# Country-code TLDs → ISO code (only used when a file gives no country).
TLD = {"nl": "NL", "de": "DE", "be": "BE", "dk": "DK", "fi": "FI", "no": "NO",
       "se": "SE", "pl": "PL", "ee": "EE", "lt": "LT", "lv": "LV", "fr": "FR",
       "it": "IT", "es": "ES", "pt": "PT", "at": "AT", "ch": "CH", "cz": "CZ",
       "sk": "SK", "hu": "HU", "si": "SI", "hr": "HR", "rs": "RS", "is": "IS",
       "ie": "IE", "lu": "LU", "gr": "GR", "ro": "RO", "bg": "BG", "uk": "GB",
       "mk": "MK", "ua": "UA", "tr": "TR", "ca": "CA", "au": "AU", "jp": "JP"}


def clean(v):
    if v is None:
        return None
    s = re.sub(r"\s+", " ", str(v)).strip() if "\n" not in str(v) else str(v).strip()
    return None if s in ("", "-", ".", "–", "None") else s


def url(v):
    v = clean(v)
    if not v or " " in v or "@" in v:
        return None
    return v if re.match(r"^https?://", v) else "http://" + v


def tld_country(*vals):
    for v in vals:
        if not v:
            continue
        host = v.split("@")[-1]
        host = re.sub(r"^https?://", "", host).split("/")[0].split("%")[0]
        m = re.search(r"\.([a-z]{2})$", host.lower())
        if m and m.group(1) in TLD:
            return TLD[m.group(1)]
    return None


def rows(path, skip):
    ws = openpyxl.load_workbook(path, data_only=True).worksheets[0]
    seen = 0
    for r in ws.iter_rows(values_only=True):
        if not any(c not in (None, "") for c in r):
            continue
        seen += 1
        if seen <= skip:
            continue
        yield list(r) + [None] * 16


people = []


def add(source, **f):
    p = {k: clean(v) for k, v in f.items()}
    if p.get("email"):
        p["email"] = p["email"].lower()
        if "@" not in p["email"]:
            p["email"] = None
    if p.get("country"):
        p["country"] = p["country"].upper()
    if not (p.get("name") or p.get("agency")):
        return
    p["sources"] = [source]
    people.append(p)


# Booker Deutschland: Kontakt | Agentur | Stadt | Web | Mail | Info
for r in rows(f"{D}/0_Booker Deutschland.xlsx", 2):
    add("Booker Deutschland", name=r[0], agency=r[1], city=r[2],
        website=url(r[3]), email=r[4], notes=r[5], function="Booker",
        country="DE")

# Bookingagenturen: Name | Sitz | Territorium | Kontaktperson | Telefon |
# Korrespondenz | Zuständigkeit | Artists — one persona per contact person.
for r in rows(f"{D}/0_Bookingagenturen.xlsx", 2):
    sitz, terr = clean(r[1]), clean(r[2])
    country = CITY_COUNTRY.get((sitz or "").lower())
    if not country and terr:
        country = {"schweiz": "CH", "westschweiz": "CH", "deutschland": "DE",
                   "österreich": "AT"}.get(terr.lower())
    notes = "\n".join(x for x in [
        terr and f"Territorium: {terr}",
        clean(r[5]) and f"Korrespondenz: {clean(r[5])}",
        clean(r[6]) and f"Zuständigkeit: {clean(r[6])}",
        clean(r[7]) and f"Artists: {clean(r[7])}",
    ] if x) or None
    names = [n.strip() for n in re.split(r",| und ", clean(r[3]) or "") if n.strip()] or [None]
    for n in names:
        add("Booking-Agenturen", name=n, agency=r[0], city=sitz, phone=r[4],
            country=country, notes=notes, function="Booking-Agentur")

# Eurosonic: Company | Arbeitsbereich | Email | First Name | Webseite |
# Land/Stadt (unlabelled) | Interessant für? / Was sind sie | Beschreibung
for r in rows(f"{D}/0_Eurosonic .xlsx", 1):
    place = clean(r[5])
    key = (place or "").lower()
    web = url(r[4])
    if key.startswith("http") and key not in COUNTRY_WORDS:
        web = web or url(place)  # a festival link in the Land column
    country = COUNTRY_WORDS.get(key) or tld_country(clean(r[2]), web)
    notes = "\n".join(x for x in [
        clean(r[6]) and f"Interessant für / Art: {clean(r[6])}",
        clean(r[7]),
    ] if x) or None
    add("Eurosonic", name=r[3], agency=r[0], function=r[1], email=r[2],
        website=web, country=country, city=CITY_WORDS.get(key), notes=notes)

# Reeperbahn 2018: company | person | country | email | language
for r in rows(f"{D}/0_Reeperbahn 2018.xlsx", 1):
    add("Reeperbahn 2018", name=r[1], agency=r[0], country=r[2], email=r[3])

# Reeperbahn 2017: Nr | Firma | Bereich | Person | Stadt | Land | Web | Mail |
# Bio | Social 1-3
for r in rows(f"{D}/0_Reeperbahn File 2017.xlsx", 0):
    social = [clean(x) for x in r[9:12] if clean(x)]
    notes = "\n".join(x for x in [clean(r[8]), *social] if x) or None
    add("Reeperbahn 2017", name=r[3], agency=r[1], function=r[2], city=r[4],
        country=r[5], website=url(r[6]), email=r[7], notes=notes)

raw = len(people)
# Merge the same person across files by e-mail: earlier files win, gaps are
# filled from later ones, notes are joined, every source is kept.
merged, by_mail = [], {}
for p in people:
    m = by_mail.get(p["email"]) if p.get("email") else None
    if m is None:
        merged.append(p)
        if p.get("email"):
            by_mail[p["email"]] = p
        continue
    for k, v in p.items():
        if k == "sources":
            m[k] += [s for s in v if s not in m[k]]
        elif k == "notes" and v and m.get("notes") and v not in m["notes"]:
            m["notes"] += "\n" + v
        elif v and not m.get(k):
            m[k] = v

for p in merged:
    c = p.get("country")
    if c and not re.match(r"^[A-Z]{2}$", c):
        p["country"] = None
    if p.get("website") and len(p["website"]) > 300:
        p["website"] = None

print(json.dumps(merged, ensure_ascii=False))
c = collections.Counter(s for p in merged for s in p["sources"])
print(f"raw {raw} merged {len(merged)} {dict(c)}", file=sys.stderr)
print("no country", sum(not p.get("country") for p in merged), "no name",
      sum(not p.get("name") for p in merged), "no mail",
      sum(not p.get("email") for p in merged), file=sys.stderr)
