"""Discover store images and publish explicitly approved CPU photos."""

import argparse
import hashlib
import html
import json
import re
import ssl
import sys
import time
from collections.abc import Iterator
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
from pathlib import Path
from typing import Any, cast
from urllib.parse import unquote, urljoin, urlsplit
from urllib.robotparser import RobotFileParser

import httpx
from bs4 import BeautifulSoup
from PIL import Image, ImageOps

from app.integrations.supabase import get_service_role_client

PUBLIC = Path(__file__).resolve().parents[3] / "frontend" / "public"
SHOPS = (
    "www.startech.com.bd",
    "www.citycomputer.com.bd",
    "trusttechbd.com",
    "www.creatus.com.bd",
    "www.binarylogic.com.bd",
    "www.ultratech.com.bd",
)
AGENT = "TechBondhuImages"
Row = dict[str, Any]


def matches(title: str, model: str) -> bool:
    tokens = re.findall(r"[a-z0-9]+", model.lower())
    if not tokens or not any(c.isdigit() for c in tokens[-1]):
        return False
    pattern = r"[\W_]*".join(tokens)
    return bool(re.search(r"(?<![a-z0-9])" + pattern + r"(?![a-z0-9])", title.lower()))


def extract(html: bytes, page: str, model: str) -> str | None:
    soup = BeautifulSoup(html, "html.parser")
    heading = soup.find("h1")
    if not heading or not matches(heading.get_text(" ", strip=True), model):
        return None
    sources = []
    for script in soup.select('script[type="application/ld+json"]'):
        try:
            data = json.loads(script.string or "")
        except ValueError:
            continue
        nodes = data.get("@graph", [data]) if isinstance(data, dict) else data
        if not isinstance(nodes, list):
            continue
        for node in nodes:
            if not isinstance(node, dict) or node.get("@type") != "Product":
                continue
            if not matches(str(node.get("name")), model):
                continue
            images = node.get("image")
            for item in images if isinstance(images, list) else [images]:
                sources.append(item.get("url") if isinstance(item, dict) else item)
    sources.extend(
        tag.get("content") for tag in soup.select('meta[property="og:image"]')
    )
    sources.extend(tag.get("src") for tag in soup.select('img[itemprop="image"]'))
    for src in sources:
        if not isinstance(src, str) or not src.strip():
            continue
        url = urljoin(page, src)
        parts = urlsplit(url)
        filename = unquote(parts.path.split("/")[-1])
        variant = re.split(r"[\s-]+", model.strip())[-1]
        if (
            parts.scheme == "https"
            and parts.netloc == urlsplit(page).netloc
            and matches(filename, variant)
            and not re.search("placeholder|no.image|logo|banner", parts.path, re.I)
        ):
            return url
    return None


class StoreClient:
    def __init__(self, client: httpx.Client):
        self.client = client
        self.rules: dict[str, RobotFileParser] = {}
        self.ready: dict[str, float] = {}
        self.blocked: set[str] = set()

    def fetch(self, url: str, *, image: bool = False) -> bytes:
        parts = urlsplit(url)
        host = parts.netloc
        if parts.scheme != "https" or host not in SHOPS or host in self.blocked:
            raise ValueError("Unavailable retailer")
        if host not in self.rules:
            self.blocked.add(host)
            robots = self.client.get(f"https://{host}/robots.txt")
            rules = RobotFileParser()
            rules.parse(
                []
                if robots.status_code == 404
                else robots.raise_for_status().text.splitlines()
            )
            self.rules[host] = rules
            self.blocked.remove(host)
            self.ready[host] = time.monotonic() + max(
                2, int(rules.crawl_delay(AGENT) or 0)
            )
        if not self.rules[host].can_fetch(AGENT, url):
            raise ValueError("Disallowed by robots.txt")
        time.sleep(max(0, self.ready[host] - time.monotonic()))
        self.ready[host] = time.monotonic() + max(
            2, int(self.rules[host].crawl_delay(AGENT) or 0)
        )
        with self.client.stream("GET", url) as response:
            if response.status_code in (403, 429, 503):
                self.blocked.add(host)
            response.raise_for_status()
            if not response.headers.get("content-type", "").startswith(
                "image/" if image else "text/html"
            ):
                raise ValueError("Unexpected media type")
            body = bytearray()
            for chunk in response.iter_bytes(65536):
                body.extend(chunk)
                if len(body) > (8 if image else 4) * 1024**2:
                    raise ValueError("Response too large")
            return bytes(body)


def processors(db: Any, slug: str | None) -> Iterator[Row]:
    offset = 0
    while True:
        query = (
            db.table("products")
            .select(
                "id,slug,model_number,image_url,categories!inner(slug),merchant_listings(product_url,is_active)"
            )
            .eq("categories.slug", "processors")
            .eq("is_active", True)
            .order("slug")
        )
        if slug:
            query = query.eq("slug", slug)
        rows = cast(list[Row], query.range(offset, offset + 99).execute().data)
        yield from rows
        if len(rows) < 100:
            return
        offset += len(rows)


def discover(
    store: StoreClient, row: Row, approved_page: str | None = None
) -> Row | None:
    pages = [m["product_url"] for m in row["merchant_listings"] if m["is_active"]]
    for host in SHOPS:
        for page in pages:
            if approved_page and page != approved_page:
                continue
            if not page.startswith(f"https://{host}/"):
                continue
            try:
                url = extract(store.fetch(page), page, row["model_number"] or "")
            except (httpx.HTTPError, ValueError) as exc:
                print(row["slug"], host, type(exc).__name__, file=sys.stderr)
                continue
            if url:
                return {
                    "slug": row["slug"],
                    "page": page,
                    "image": url,
                    "permission": "",
                }
    return None


def optimize(raw: bytes) -> bytes:
    with Image.open(BytesIO(raw), formats=["JPEG", "PNG", "WEBP"]) as photo:
        if (
            min(photo.size) < 200
            or photo.width * photo.height > 16000000
            or getattr(photo, "is_animated", False)
        ):
            raise ValueError("Invalid photo dimensions or animation")
        output = BytesIO()
        pixels = ImageOps.exif_transpose(photo).convert("RGBA")
        pixels.thumbnail((1000, 1000), Image.Resampling.LANCZOS)
        pixels.save(output, "WEBP", quality=88, method=6)
        return output.getvalue()


def publish(db: Any, store: StoreClient, row: Row, approved: Row) -> str:
    slug = row["slug"]
    if (
        not re.fullmatch("[a-z0-9-]+", slug)
        or approved["slug"] != slug
        or not approved.get("permission", "").strip()
    ):
        raise ValueError("Missing approval or invalid slug")
    match = discover(store, row, approved["page"])
    if (
        not match
        or match["page"] != approved["page"]
        or match["image"] != approved["image"]
    ):
        raise ValueError("Reviewed listing or image changed")
    data = optimize(store.fetch(match["image"], image=True))
    digest = hashlib.sha256(data).hexdigest()[:16]
    url = f"/products/cpu/store/{slug}-{digest}.webp"
    target = PUBLIC / url.lstrip("/")
    target.parent.mkdir(parents=True, exist_ok=True)
    if not target.exists():
        with target.open("xb") as file:
            file.write(data)
    if target.read_bytes() != data:
        raise ValueError("Existing file differs")
    if row["image_url"] != url:
        query = db.table("products").update({"image_url": url}).eq("id", row["id"])
        if row["image_url"] is None:
            query = query.is_("image_url", "null")
        else:
            query = query.eq("image_url", row["image_url"])
        if not query.execute().data:
            raise ValueError("Product changed during import")
    return url


def review_page(path: Path, pending: list[Row]) -> Path:
    cards = []
    for entry in pending:
        slug = entry["slug"]
        if not re.fullmatch("[a-z0-9-]+", slug):
            raise ValueError("Invalid processor slug")
        for field in ("image", "page"):
            url = urlsplit(entry[field])
            if url.scheme != "https" or url.netloc not in SHOPS:
                raise ValueError(f"Unexpected {field} URL for {slug}")
        current = (PUBLIC / "products" / "cpu" / f"{slug}.webp").resolve()
        local = (
            f'<img src="{current.as_uri()}" alt="Local photo">'
            if current.is_file()
            else "No local photo"
        )
        image = html.escape(entry["image"])
        page = html.escape(entry["page"])
        data = html.escape(json.dumps(entry))
        cards.append(f"""
        <section data-entry="{data}"><h2>{slug}</h2>
        <div><figure>{local}<figcaption>Original catalog</figcaption></figure>
        <figure><a href="{image}" target="_blank" rel="noreferrer">
        <img loading="lazy" src="{image}" alt="Open store image"></a>
        <figcaption><a target="_blank" rel="noreferrer" href="{page}">
        Store listing ↗</a></figcaption></figure></div>
        <label>Reuse permission or license reference
        <input placeholder="Leave blank to skip"></label></section>""")
    output = path.with_suffix(".review.html")
    template = (
        Path(__file__).with_name("processor_review.html").read_text(encoding="utf-8")
    )
    output.write_text(
        template.replace("<!-- cards -->", "".join(cards)), encoding="utf-8"
    )
    return output


def preview_shop(entries: list[Row]) -> int:
    folder = PUBLIC.parent / ".processor-previews"
    folder.mkdir(exist_ok=True)
    count = 0
    with httpx.Client(
        headers={"User-Agent": AGENT}, verify=ssl.create_default_context(), timeout=12
    ) as client:
        store = StoreClient(client)
        for entry in entries:
            slug = entry["slug"]
            target = folder / f"{slug}.webp"
            try:
                if not target.exists():
                    data = optimize(store.fetch(entry["image"], image=True))
                    with target.open("xb") as file:
                        file.write(data)
                count += 1
                print("Preview ready", slug, flush=True)
            except (
                httpx.HTTPError,
                ValueError,
                OSError,
                Image.DecompressionBombError,
            ) as exc:
                print(slug, exc, file=sys.stderr)
    return count


def preview(path: Path, selected: str | None) -> None:
    groups: dict[str, list[Row]] = {}
    for line in path.read_text(encoding="utf-8-sig").splitlines():
        if not line.strip():
            continue
        entry = json.loads(line)
        slug = entry["slug"]
        if entry.get("error") or (selected and selected != slug):
            continue
        image = urlsplit(entry["image"])
        if (
            not re.fullmatch("[a-z0-9-]+", slug)
            or image.netloc not in SHOPS
            or image.netloc != urlsplit(entry["page"]).netloc
            or not matches(unquote(image.path.split("/")[-1]), slug.split("-")[-1])
        ):
            raise ValueError(f"Invalid preview source for {slug}")
        groups.setdefault(image.netloc, []).append(entry)
    if not groups:
        raise ValueError("No matching preview candidates")
    with ThreadPoolExecutor(max_workers=3) as pool:
        count = sum(pool.map(preview_shop, groups.values()))
    total = sum(map(len, groups.values()))
    print(f"Local previews ready: {count}/{total}")
    if count < total:
        raise SystemExit(1)


def main() -> None:
    cli = argparse.ArgumentParser()
    cli.add_argument("--slug")
    cli.add_argument("--include-existing", action="store_true")
    cli.add_argument("--apply", type=Path, metavar="REVIEWED.jsonl")
    cli.add_argument("--report", type=Path)
    cli.add_argument("--preview", type=Path, metavar="CANDIDATES.jsonl")
    args = cli.parse_args()
    if args.preview:
        if args.apply or args.report:
            cli.error("Use --preview separately from --apply or --report")
        try:
            preview(args.preview, args.slug)
        except (OSError, ValueError, KeyError) as exc:
            cli.error(str(exc))
        return
    approvals = {}
    pending = []
    unmatched = 0
    if args.apply:
        if args.report:
            cli.error("Choose discovery or apply")
        try:
            contents = args.apply.read_text(encoding="utf-8-sig")
        except FileNotFoundError:
            cli.error(
                f"Review file not found: {args.apply}. "
                "Open the review HTML in a browser, enter a reuse reference for "
                "at least one cleared photo, click 'Download reviewed file', "
                "then use the downloaded file's actual path after --apply."
            )
        except (OSError, UnicodeError) as exc:
            cli.error(f"Cannot read review file {args.apply}: {exc}")
        for line in contents.splitlines():
            if line.strip():
                entry = json.loads(line)
                if args.slug and entry["slug"] != args.slug:
                    continue
                if entry.get("error"):
                    unmatched += 1
                elif entry.get("permission", "").strip():
                    approvals[entry["slug"]] = entry
                else:
                    pending.append(entry)
        if pending:
            review = review_page(args.apply, pending)
            print(f"Pending review: {len(pending)}. Open {review.resolve()}")
        if unmatched:
            print(f"No matching image: {unmatched}")
        if not approvals:
            if not pending and not unmatched:
                cli.error("No matching entries in the review file")
            print("0 photos imported. Existing photos and database left unchanged.")
            return
    results = []
    failures = 0
    db = get_service_role_client()
    with httpx.Client(
        headers={"User-Agent": AGENT}, verify=ssl.create_default_context(), timeout=12
    ) as client:
        store = StoreClient(client)
        for row in processors(db, args.slug):
            if row["image_url"] and not args.include_existing:
                continue
            if args.apply:
                if row["slug"] not in approvals:
                    continue
                entry = approvals.pop(row["slug"])
                try:
                    url = publish(db, store, row, entry)
                    print(row["slug"], row["image_url"], "->", url)
                except (
                    httpx.HTTPError,
                    ValueError,
                    OSError,
                    Image.DecompressionBombError,
                ) as exc:
                    print(row["slug"], exc, file=sys.stderr)
                    failures += 1
                continue
            result = discover(store, row)
            line = json.dumps(
                result or {"slug": row["slug"], "error": "No matching image"}
            )
            results.append(line)
            print(line, flush=True)
    if args.report:
        with args.report.open("x", encoding="utf-8") as report:
            report.writelines(line + "\n" for line in results)
    if args.apply and approvals:
        print("Skipped (existing or missing):", *approvals, file=sys.stderr)
        failures += len(approvals)
    if failures:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
