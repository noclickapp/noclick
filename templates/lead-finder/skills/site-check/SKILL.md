---
name: site-check
description: Check many businesses' own websites at once for their emails, phones and online booking, from the raw page. Use before adding any lead.
---

# Checking a list of websites

A page read for its text can leave out buttons, links and footers: a "Book now" button, a booking widget or a
`mailto:` link. This script reads each site's raw home page, plus up to two of its contact or booking pages, and says
what it found. Run it with the `code` tool (python), with SITES set to the domains you're checking: all of them in
one run, up to 20. Paste it as it is; change only SITES.

```python
import re, json, urllib.request as u, urllib.parse as p, concurrent.futures as cf
SITES = ["larkhollow.example", "pebblepaw.example"]
BOOK = r"book(?:ing)? (?:now|online)|schedule (?:now|online)|online (?:booking|scheduling)|(?:request|book|schedule|make) an? (?:appointment|visit)"
TOOLS = r"zocdoc|nexhealth|localmed|flexbook|dental4\.me|simplifeye|yapiapp|lighthouse360|getweave|modento|opencare|calendly|acuityscheduling|squareup|square\.site|vagaro|booksy|fresha|mindbody|schedulicity|setmore|gettimely|janeapp|moego|gingr|petexec|revelationpets|pawfinity|daysmart|resy|opentable|exploretock|bookings-service|/book-online"
def get(url):
    try:
        req = u.Request(url, headers={"User-Agent": "Mozilla/5.0 (Macintosh) AppleWebKit/537.36 Chrome/124 Safari/537.36"})
        with u.urlopen(req, timeout=10) as r:
            return r.geturl(), r.read(1_500_000).decode("utf-8", "ignore")
    except Exception as e:
        return url, "ERROR " + str(e)[:60]
def check(site):
    home, html = get("https://" + site)
    if html.startswith("ERROR"):
        return {"site": site, "error": html}
    more = [p.urljoin(home, l) for l in re.findall(r'href=["\']([^"\'#]+)', html) if re.search(r"contact|appoint|book|schedul|new-patient", l, re.I)]
    pages = [html] + [get(l)[1] for l in list(dict.fromkeys(m for m in more if site in p.urlparse(m).netloc.lower()))[:2]]
    raw = " ".join(pages); text = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", re.sub(r"(?is)<style\b.*?</style>", " ", raw)))
    links = re.findall(r'(?:href|src)=["\']([^"\']+)', raw)
    emails = set(re.findall(r"mailto:([^\"'?\s]+)", raw)) | set(re.findall(r"[\w.%+-]+@[a-z][\w-]*(?:\.[\w-]+)*\.[a-z]{2,}", text, re.I))
    emails |= {"".join(chr(int(h[i:i + 2], 16) ^ int(h[:2], 16)) for i in range(2, len(h), 2)) for h in re.findall(r'data-cfemail="([0-9a-f]+)"', raw)}
    title = re.search(r"<title[^>]*>([^<]{1,200})", html, re.I)
    return {"site": site, "url": home, "title": re.sub(r"\s+", " ", title.group(1)).strip()[:70] if title else None,
            "emails": sorted({e.lower().strip(".\\") for e in emails if not re.search(r"\.(png|jpe?g|gif|webp|svg)$|sentry|wixpress|example|domain\.com", e, re.I)})[:4],
            "phones": sorted({re.sub(r"\D", "", t)[-10:] for t in re.findall(r'tel:([+\d().\- ]{7,})', raw)})[:2],
            "booking_tools": sorted({m.lower() for m in re.findall(TOOLS, " ".join(links), re.I)})[:4],
            "booking_links": sorted({l for l in links if l.startswith("http") and site not in l.lower() and re.search(r"(?<!face)book|schedul|appoint|request|reserv", l, re.I)})[:3],
            "booking_words": [text[max(0, m.start() - 45):m.end() + 25] for m in re.finditer(BOOK, text, re.I)][:2]}
with cf.ThreadPoolExecutor(16) as pool:
    for row in pool.map(check, SITES):
        print(json.dumps(row))
```

## Reading what it prints

One line per site:

- `emails`: printed on the site, in its text or a `mailto:` link. Use one at the business's own domain first; a free
  mail address (gmail, yahoo) is fine when it's the only one. Never one at another business's domain (a web
  designer's, a font maker's, a franchise's head office).
- `phones`: from the site's tap-to-call links.
- `booking_tools`: a booking service the site links to or embeds (zocdoc, vagaro, square, moego...). Any one means the
  business takes bookings online.
- `booking_links`: links to another site with book, schedule, appointment or request in the address. One that leads
  to a booking or request page means the business takes bookings online, even when staff confirm the time later.
- `title`: the page's title, which usually names the business.
- `booking_words`: where the site talks about booking, with the words around it. "Book online", "Schedule online" or
  "Book now" on a button means online booking; "Call to schedule an appointment" or a number next to "Request an
  appointment" means by phone. A "Request an appointment" form on their own site, with nothing in booking_tools or
  booking_links, is a request by email, not online booking: say so.
- `error`: the site refused the script (403, timeout). Read that one with fetch instead, and judge it from its text.

The script only reads. It never submits a form or follows a booking link.
