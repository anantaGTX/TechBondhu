"""Refresh active merchant offers using explicit product-level availability."""

import argparse
import json
import ssl
import time
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import UTC, datetime, timedelta
from html.parser import HTMLParser
from typing import Any, cast
from urllib.parse import urljoin, urlsplit
from urllib.robotparser import RobotFileParser

import httpx

from app.integrations.supabase import get_service_role_client

HOSTS = {
    "www.startech.com.bd",
    "www.ultratech.com.bd",
    "www.creatus.com.bd",
    "trusttechbd.com",
    "www.binarylogic.com.bd",
    "computersource.com.bd",
    "potakait.com",
    "www.starcomputer.com.bd",
    "smartbd.com",
    "www.citycomputer.com.bd",
    "www.speedtech.com.bd",
    "zeontechbd.com",
    "technohouse.com.bd",
    "www.samantacomputer.com",
}
AGENT = "TechBondhuStock"


class StockParser(HTMLParser):
    def __init__(self, host: str):
        super().__init__()
        self.host = host
        self.values: set[str] = set()
        self.quantities: set[int] = set()
        self.star_badge = False
        self.status_cell = False
        self.structured = False
        self.stock_list = False

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        fields = dict(attrs)
        if self.host == "www.starcomputer.com.bd" and tag == "span":
            self.star_badge = {
                "rounded-full",
                "font-black",
                "uppercase",
                "tracking-wider",
            }.issubset((fields.get("class") or "").split())
        if (
            self.host == "computersource.com.bd"
            and tag == "link"
            and fields.get("itemprop") == "availability"
        ):
            self.record((fields.get("href") or "").rstrip("/").split("/")[-1])
        if tag == "script":
            self.structured = fields.get("type") == "application/ld+json"
        if tag == "li" and self.host in {
            "www.citycomputer.com.bd",
            "www.ultratech.com.bd",
        }:
            self.stock_list = "product-stock" in (fields.get("class") or "").split()
        if tag == "meta" and fields.get("property") in (
            "product:availability",
            "og:availability",
        ):
            value = fields.get("content") or ""
            # Computer Source uses an undocumented numeric code here.
            if self.host != "computersource.com.bd" or not value.isdecimal():
                self.record(value)
        if tag == "td" and self.host == "www.startech.com.bd":
            self.status_cell = "product-status" in (fields.get("class") or "").split()

    def handle_endtag(self, tag: str) -> None:
        if tag == "span":
            self.star_badge = False
        if tag == "script":
            self.structured = False
        if tag == "li":
            self.stock_list = False
        if tag == "td":
            self.status_cell = False

    def handle_data(self, data: str) -> None:
        if self.structured:
            try:
                document = json.loads(data)
            except ValueError:
                return
            nodes = (
                document.get("@graph", [document])
                if isinstance(document, dict)
                else document
            )
            if not isinstance(nodes, list):
                return
            for node in nodes:
                if not isinstance(node, dict) or node.get("@type") != "Product":
                    continue
                offers = node.get("offers")
                for offer in offers if isinstance(offers, list) else [offers]:
                    if not isinstance(offer, dict):
                        continue
                    level = offer.get("inventoryLevel")
                    if isinstance(level, dict) and level.get("unitCode") in (
                        None,
                        "C62",
                        "H87",
                        "EA",
                    ):
                        value = str(level.get("value"))
                        if value.isascii() and value.isdecimal() and len(value) <= 9:
                            self.quantities.add(int(value))
                    if isinstance(offer.get("availability"), str):
                        self.record(offer["availability"].rstrip("/").split("/")[-1])
        if self.star_badge and data.strip().lower() in {
            "in stock",
            "out of stock",
            "pre order",
            "pre-order",
        }:
            self.record(data)
        if self.stock_list and data.strip() and data.strip() != "Stock:":
            self.record(data)
        if self.status_cell and data.strip():
            self.record(data)

    def record(self, value: str) -> None:
        key = "".join(value.lower().split()).replace("_", "").replace("-", "")
        self.values.add(
            {
                "instock": "in_stock",
                "outofstock": "out_of_stock",
                "preorder": "preorder",
            }.get(key, "unknown")
        )

    def quantity(self) -> int | None:
        if self.result() != "in_stock" or len(self.quantities) != 1:
            return None
        return next(iter(self.quantities)) or None

    def result(self) -> str:
        if 0 in self.quantities and "in_stock" in self.values:
            return "unknown"
        return next(iter(self.values)) if len(self.values) == 1 else "unknown"


def fetch_listing(
    client: httpx.Client, rules: RobotFileParser, host: str, url: str
) -> httpx.Response | None:
    for _ in range(4):
        target = urlsplit(url)
        if (
            target.scheme != "https"
            or target.netloc != host
            or not rules.can_fetch(AGENT, url)
        ):
            return None
        time.sleep(max(2, int(rules.crawl_delay(AGENT) or 0)))
        page = client.get(url)
        if not page.has_redirect_location:
            return page
        url = urljoin(url, page.headers["location"])
    return None


def check_shop(
    group: tuple[str, list[dict[str, Any]]],
) -> list[tuple[str, str, int | None]]:
    host, rows = group
    results = []
    with httpx.Client(
        headers={"User-Agent": AGENT}, timeout=10, verify=ssl.create_default_context()
    ) as client:
        rules = RobotFileParser()
        try:
            response = client.get(f"https://{host}/robots.txt")
            if response.status_code == 404:
                rules.parse([])
            else:
                response.raise_for_status()
                rules.parse(response.text.splitlines())
        except httpx.HTTPError as exc:
            print(host, "robots unavailable", type(exc).__name__, flush=True)
            return []
        for row in rows:
            url = row["product_url"]
            try:
                page = fetch_listing(client, rules, host, url)
                if page is None:
                    continue
                if page.status_code in (403, 429, 503):
                    break
                if page.status_code != 200 or "text/html" not in page.headers.get(
                    "content-type", ""
                ):
                    continue
                parser = StockParser(host)
                parser.feed(page.text)
                parser.close()
                status = parser.result()
                if status != "unknown":
                    results.append((row["id"], status, parser.quantity()))
            except (httpx.HTTPError, ValueError):
                continue
    print(host, len(results), "verified of", len(rows), flush=True)
    return results


def refresh(apply: bool, exclude: list[str]) -> None:
    db = get_service_role_client()
    shops: dict[str, list[dict[str, Any]]] = defaultdict(list)
    offset = 0
    while True:
        rows = cast(
            list[dict[str, Any]],
            db.table("merchant_listings")
            .select("id,product_url,stock_checked_at")
            .eq("is_active", True)
            .order("id")
            .range(offset, offset + 499)
            .execute()
            .data,
        )
        for row in rows:
            checked_at = row.get("stock_checked_at")
            if checked_at and datetime.now(UTC) - datetime.fromisoformat(
                checked_at
            ) < timedelta(hours=1):
                continue
            url = urlsplit(row["product_url"])
            if (
                url.scheme == "https"
                and url.netloc in HOSTS
                and url.netloc not in exclude
            ):
                shops[url.netloc].append(row)
        offset += len(rows)
        if len(rows) < 500:
            break
    totals: Counter[str] = Counter()
    checked = datetime.now(UTC).isoformat()
    with ThreadPoolExecutor(max_workers=4) as pool:
        jobs = [pool.submit(check_shop, group) for group in shops.items()]
        for job in as_completed(jobs):
            for listing_id, status, quantity in job.result():
                if apply:
                    (
                        db.table("merchant_listings")
                        .update(
                            {
                                "stock": status,
                                "stock_checked_at": checked,
                                "stock_quantity": quantity,
                            }
                        )
                        .eq("id", listing_id)
                        .eq("is_active", True)
                        .execute()
                    )
                totals[status] += 1
    print("Applied" if apply else "Preview", dict(totals), "of", offset, flush=True)


if __name__ == "__main__":
    cli = argparse.ArgumentParser()
    cli.add_argument("--apply", action="store_true")
    cli.add_argument("--exclude", action="append", choices=sorted(HOSTS), default=[])
    cli.add_argument("--repeat", action="store_true", help="Repeat every six hours")
    args = cli.parse_args()
    while True:
        refresh(args.apply, args.exclude)
        if not args.repeat:
            break
        time.sleep(6 * 3600)
