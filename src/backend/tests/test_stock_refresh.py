from datetime import UTC, datetime, timedelta

from app.services.product_service import current_stock
from app.workers.stock_refresh import StockParser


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
