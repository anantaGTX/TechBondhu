from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field


class ProcessorFilters(BaseModel):
    q: str = Field(default="", max_length=100)
    page: int = Field(default=1, ge=1, le=1000000)
    sort: Literal[
        "recommended", "price_asc", "price_desc", "name", "cores", "boost"
    ] = "recommended"
    brand: list[str] = Field(default_factory=list)
    series: list[str] = Field(default_factory=list)
    socket: list[str] = Field(default_factory=list)
    cores: list[int] = Field(default_factory=list)
    threads: list[int] = Field(default_factory=list)
    cache: list[float] = Field(default_factory=list)
    memory: list[str] = Field(default_factory=list)
    availability: list[Literal["In stock", "Out of stock"]] = Field(
        default_factory=list
    )
    min_price: int | None = Field(None, ge=0)
    max_price: int | None = Field(None, ge=0)
    min_base: float | None = Field(None, ge=0)
    min_boost: float | None = Field(None, ge=0)
    max_tdp: float | None = Field(None, ge=0)


class ProcessorCard(BaseModel):
    slug: str
    name: str
    image_url: str | None
    socket: str | None
    cores: int | None
    threads: int | None
    boost: float | None
    cache: float | None
    tdp: float | None
    price: float | None
    price_date: datetime | None
    availability: str | None
    stores: int


class ProcessorCatalog(BaseModel):
    items: list[ProcessorCard]
    total: int
    facets: dict[str, dict[str, int]]
    limits: dict[str, float | None]


class MerchantOffer(BaseModel):
    id: UUID
    merchant_name: str
    merchant_slug: str
    merchant_logo_url: str | None = None
    title: str
    product_url: str
    price: float
    currency: str
    stock: str
    stock_quantity: int | None = None
    stock_checked_at: datetime | None = None
    last_checked_at: datetime | None = None
    price_history: list["PricePoint"] = Field(default_factory=list)


class PricePoint(BaseModel):
    price: float
    currency: str
    captured_at: datetime


class ProductSummary(BaseModel):
    id: UUID
    name: str
    slug: str
    brand_name: str | None = None
    category_name: str
    category_slug: str
    model_number: str | None = None
    image_url: str | None = None
    lowest_price: float | None = None
    currency: str = "BDT"
    offer_count: int = 0
    ram_types: list[str] = Field(default_factory=list)
    socket: str | None = None
    tdp_w: float | None = None
    core_count: int | None = None
    thread_count: int | None = None
    base_clock_ghz: float | None = None
    boost_clock_ghz: float | None = None
    l3_cache_mb: float | None = None
    offers: list[MerchantOffer] = Field(default_factory=list)


class ProductDetail(BaseModel):
    id: UUID
    name: str
    slug: str
    model_number: str | None = None
    description: str | None = None
    image_url: str | None = None
    brand_name: str | None = None
    category_name: str
    category_slug: str
    socket: str | None = None
    tdp_w: float | None = None
    max_power_w: float | None = None
    ram_types: list[str] = Field(default_factory=list)
    core_count: int | None = None
    thread_count: int | None = None
    base_clock_ghz: float | None = None
    boost_clock_ghz: float | None = None
    l3_cache_mb: float | None = None
    specification_source_url: str | None = None
    offers: list[MerchantOffer]
