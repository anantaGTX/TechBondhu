from datetime import UTC, datetime, timedelta

from app.services.product_service import current_stock
from app.workers.stock_refresh import StockParser, fetch_listing


def parse(html: str, host: str = "www.startech.com.bd") -> str:
    parser = StockParser(host)
    parser.feed(html)
    parser.close()
    return parser.result()


def test_explicit_status_only() -> None:
    assert parse("<button>Buy Now</button>") == "unknown"
    assert parse('<td class="product-status">In Stock</td>') == "in_stock"
    assert (
        parse('<meta property="product:availability" content="Out of Stock">')
        == "out_of_stock"
    )
    assert (
        parse(
            '<li class="product-stock"><b>Stock:</b><span>In Stock</span></li>',
            "www.ultratech.com.bd",
        )
        == "in_stock"
    )


def test_structured_stock_and_conflict() -> None:
    html = """<script type="application/ld+json">
    {"@type":"Product","offers":{"availability":"https://schema.org/OutOfStock"}}
    </script>"""
    assert parse(html) == "out_of_stock"
    assert parse(html + '<td class="product-status">In Stock</td>') == "unknown"


def test_stale_stock_is_unverified() -> None:
    offer = {
        "stock": "in_stock",
        "last_checked_at": (datetime.now(UTC) - timedelta(days=3)).isoformat(),
    }
    assert current_stock(offer) == "unknown"
    offer["stock_checked_at"] = datetime.now(UTC).isoformat()
    assert current_stock(offer) == "in_stock"


def test_shop_specific_markup() -> None:
    assert (
        parse(
            '<meta property="product:availability" content="10">'
            '<link itemprop="availability" href="https://schema.org/InStock">',
            "computersource.com.bd",
        )
        == "in_stock"
    )
    assert (
        parse(
            '<span class="font-black uppercase tracking-wider rounded-full">'
            '<i></i> Out of Stock</span>',
            "www.starcomputer.com.bd",
        )
        == "out_of_stock"
    )


def test_explicit_inventory_only() -> None:
    parser = StockParser("smartbd.com")
    parser.feed('<meta property="product:availability" content="In Stock">')
    assert parser.quantity() is None
    parser.feed(
        '<script type="application/ld+json">'
        '{"@type":"Product","offers":{"inventoryLevel":{"value":7}}}</script>'
    )
    assert parser.quantity() == 7
    parser.feed(
        '<script type="application/ld+json">'
        '{"@type":"Product","offers":{"inventoryLevel":{"value":0}}}</script>'
    )
    assert parser.result() == "unknown"
    assert parser.quantity() is None


def test_redirects_obey_retailer_boundary_and_robots() -> None:
    from unittest.mock import patch
    from urllib.robotparser import RobotFileParser

    import httpx

    host = "smartbd.com"
    rules = RobotFileParser()
    rules.parse(["User-agent: *", "Disallow: /private"])

    def respond(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/product":
            return httpx.Response(200)
        return httpx.Response(301, headers={"Location": destination})

    with (
        patch("app.workers.stock_refresh.time.sleep"),
        httpx.Client(transport=httpx.MockTransport(respond)) as client,
    ):
        for target in [
            "/private",
            "https://other.example/product",
            "http://smartbd.com/product",
            "/loop",
        ]:
            destination = target
            assert (
                fetch_listing(client, rules, host, "https://smartbd.com/start") is None
            )
        destination = "/product"
        assert (
            fetch_listing(client, rules, host, "https://smartbd.com/start") is not None
        )
