"""Reads "Soybomb Kontakte (Macro).xlsm" (sheet Kontakte) and writes its
contacts as persona JSON (stdout), in the shape of import-personas.py.
Usage: python import-persona-contacts.py <file.xlsm> > contacts.json

Columns: Name | Pseudo | BK | weitere Files | Bezug | Branche |
Arbeit/Funktion | Genaue Bezeichnung | Firma / Act | Land |
Kanton / Bundesland | Stadtgebiet | Ort | Mail | Telefon | Faceb. | Insta
"""
import sys, re, json, collections, openpyxl

SOURCE = "Soybomb Kontakte"
COUNTRY_FIX = {"USA": "US", "UK": "GB", "ENG": "GB"}
EMAIL = re.compile(r"[\w.+'-]+@[\w-]+(\.[\w-]+)+")
PHONE = re.compile(r"^[\s+0-9()/.\-]+$")


def clean(v):
    if v is None:
        return None
    s = str(v).replace("‭", "").replace("‬", "").strip()
    s = "\n".join(re.sub(r"[ \t]+", " ", line).strip() for line in s.splitlines())
    return None if s in ("", "-", ".", "–") else s


def link(cell):
    """URL behind a cell ("Link" with a hyperlink), or a bare handle/URL."""
    if cell.hyperlink and cell.hyperlink.target:
        return cell.hyperlink.target.strip()
    v = clean(cell.value)
    if not v or v.lower() == "link":
        return None
    return v


ws = openpyxl.load_workbook(sys.argv[1]).worksheets[0]
people = []
for row in ws.iter_rows(min_row=2):
    v = [clean(c.value) for c in row] + [None] * 17
    if not v[0]:
        continue
    notes = []
    if v[1]:
        notes.append(f"Pseudonym: {v[1]}")
    if v[3]:
        notes.append(f"Weitere Files: {v[3]}")

    # Mail: real addresses, otherwise a hint who/where to reach them through.
    emails = [m.group(0) for m in EMAIL.finditer(v[13] or "")]
    if v[13] and not emails:
        notes.append(f"Kontakt über: {v[13]}")

    # Telefon: numbers; street addresses and stray mails go elsewhere.
    phone = None
    if v[14]:
        if EMAIL.search(v[14]):
            emails += [m.group(0) for m in EMAIL.finditer(v[14])]
        elif all(PHONE.match(re.sub(r"^(CH|DE|AT)\s+", "", l)) for l in v[14].splitlines()):
            phone = v[14]
        else:
            notes.append(f"Adresse: {v[14]}")
    if len(emails) > 1:
        notes.append("Weitere Mail: " + ", ".join(emails[1:]))

    # Land: one ISO code; "CH, IT" keeps the first and notes the rest.
    country = None
    if v[9]:
        codes = [COUNTRY_FIX.get(c.strip().upper(), c.strip().upper()) for c in v[9].split(",")]
        codes = [c for c in codes if re.match(r"^[A-Z]{2}$", c)]
        country = codes[0] if codes else None
        if len(codes) > 1 or not codes:
            notes.append(f"Land: {v[9]}")

    # Website: Instagram, else Facebook.
    insta, fb = link(row[16]) if len(row) > 16 else None, link(row[15])
    if insta and not insta.startswith("http"):
        insta = f"https://www.instagram.com/{insta.lstrip('@')}/"
    if fb and fb.startswith("http"):
        # Drop Facebook's tracking parameters; profile.php needs its ?id=.
        base, _, query = fb.partition("?")
        uid = re.search(r"(?:^|&)id=(\d+)", query)
        fb = f"{base}?id={uid.group(1)}" if "profile.php" in base and uid else base
    else:
        fb = None
    website = insta or fb

    relation = {"Professionel": "Professionell"}.get(v[4], v[4])
    people.append({
        "name": v[0], "contact_person": v[2], "relation": relation,
        "industry": v[5], "function": v[6], "job_title": v[7], "agency": v[8],
        "country": country, "region": v[10], "district": v[11], "city": v[12],
        "email": emails[0].lower() if emails else None, "phone": phone,
        "website": website, "notes": "\n".join(notes) or None,
        "sources": [SOURCE],
    })

# The same address twice in the list → one persona.
merged, by_mail = [], {}
for p in people:
    m = by_mail.get(p["email"]) if p["email"] else None
    if m is None:
        merged.append(p)
        if p["email"]:
            by_mail[p["email"]] = p
        continue
    for k, val in p.items():
        if val and not m.get(k):
            m[k] = val

print(json.dumps(merged, ensure_ascii=False))
print(f"rows {len(people)} merged {len(merged)}", file=sys.stderr)
for k in ["email", "phone", "website", "country", "relation", "contact_person"]:
    print(k, sum(bool(p[k]) for p in merged), file=sys.stderr)
print(collections.Counter(p["relation"] for p in merged), file=sys.stderr)
