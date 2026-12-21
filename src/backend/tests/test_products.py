import asyncio
from unittest.mock import patch

from httpx import ASGITransport, AsyncClient, Response

from app.api.v1.routes.products import get_product_service
from app.main import app
from app.repositories.product_repository import ProductRepository
from app.schemas.common import Page
from app.schemas.product import ProductDetail, ProductSummary


class EmptyProductService:
    def list_products(
        self,
        *,
        query: str | None,
        category: str | None,
        page: int,
        page_size: int,
    ) -> Page[ProductSummary]:
        _ = query, category
        return Page(items=[], page=page, page_size=page_size, total=0)

    def get_product(self, slug: str) -> ProductDetail | None:
        _ = slug
        return None


def test_catalog_filters_and_validation() -> None:
    async def request() -> None:
        url = "/api/v1/products/catalog/processors"
        async with AsyncClient(
            transport=ASGITransport(app=app), base_url="http://testserver"
        ) as client:
            for invalid in ("page=0", "sort=other", "min_price=-1"):
                assert (await client.get(f"{url}?{invalid}")).status_code == 422
            result = await client.get(
                f"{url}?brand=AMD&brand=Intel&cores=6&min_boost=4.1&sort=boost"
            )
            assert result.status_code == 200
            assert result.json()["items"] == []

    empty = {"total": 0, "items": [], "limits": {}, "facets": {}}
    with patch.object(ProductRepository, "processors", return_value=empty) as query:
        asyncio.run(request())
        query.assert_called_once_with(
            {
                "page": 1,
                "brand": ["AMD", "Intel"],
                "q": "",
                "cores": [6],
                "min_boost": 4.1,
                "sort": "boost",
            }
        )


def test_list_products_starts_empty() -> None:
    async def request_products() -> Response:
        transport = ASGITransport(app=app)
        async with AsyncClient(
            transport=transport,
            base_url="http://testserver",
        ) as client:
            return await client.get("/api/v1/products")

    app.dependency_overrides[get_product_service] = EmptyProductService
    try:
        response = asyncio.run(request_products())
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 200
    assert response.json() == {
        "items": [],
        "page": 1,
        "page_size": 20,
        "total": 0,
    }
