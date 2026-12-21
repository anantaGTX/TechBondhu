from io import BytesIO
from pathlib import Path
from unittest.mock import MagicMock

import httpx
import pytest
from PIL import Image

from app.workers import processor_images as worker

PAGE = "https://www.startech.com.bd/processor"
PHOTO = "https://www.startech.com.bd/ryzen-5-5600.jpg"
HTML = (
    b"<h1>AMD Ryzen 5 5600 CPU</h1>"
    b'<meta property="og:image" content="/ryzen-5-5600.jpg">'
)


@pytest.mark.parametrize("bad", [b"5600X", b"5600G", b"5600GT", b"7600"])
def test_wrong_variant(bad: bytes) -> None:
    assert (
        worker.extract(HTML.replace(b"5600 CPU", bad + b" CPU"), PAGE, "Ryzen 5 5600")
        is None
    )
    assert (
        worker.extract(HTML.replace(b"5600.jpg", bad + b".jpg"), PAGE, "Ryzen 5 5600")
        is None
    )


def test_structured_image_and_external_url() -> None:
    html = b"""<h1>Intel Core i5 12400F</h1><script type="application/ld+json">
    {"@type":"Product","name":"Core i5-12400F","image":[{"url":"/12400f.jpg"}]}
    </script>"""
    assert (
        worker.extract(html, PAGE, "Core i5-12400F")
        == "https://www.startech.com.bd/12400f.jpg"
    )
    assert (
        worker.extract(
            HTML.replace(b"/ryzen", b"//other.test/ryzen"), PAGE, "Ryzen 5 5600"
        )
        is None
    )


def test_missing_review_file(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    monkeypatch.setattr(worker.sys, "argv", ["worker", "--apply", "missing.jsonl"])
    monkeypatch.setattr(Path, "read_text", MagicMock(side_effect=FileNotFoundError))
    with pytest.raises(SystemExit) as error:
        worker.main()
    assert error.value.code == 2
    assert "Download reviewed file" in capsys.readouterr().err


def test_local_preview(monkeypatch: pytest.MonkeyPatch) -> None:
    entry = {"slug": "amd-ryzen-5-5600", "page": PAGE, "image": PHOTO, "permission": ""}
    path = MagicMock()
    path.read_text.return_value = worker.json.dumps(entry)
    download = MagicMock(return_value=1)
    monkeypatch.setattr(worker, "preview_shop", download)
    worker.preview(path, None)
    download.assert_called_once_with([entry])
    for image in (PHOTO.replace("5600", "5600x"), "https://example.org/5600.jpg"):
        path.read_text.return_value = worker.json.dumps({**entry, "image": image})
        with pytest.raises(ValueError, match="Invalid preview source"):
            worker.preview(path, None)
    assert download.call_count == 1


def test_pending_review(monkeypatch: pytest.MonkeyPatch) -> None:
    entry = {"slug": "amd-ryzen-5-5600", "page": PAGE, "image": PHOTO, "permission": ""}
    db = MagicMock()
    monkeypatch.setattr(worker, "get_service_role_client", db)
    monkeypatch.setattr(worker.sys, "argv", ["worker", "--apply", "review.jsonl"])
    original = Path.read_text

    def read(path: Path, **kwargs: str) -> str:
        if path.name == "review.jsonl":
            return worker.json.dumps(entry)
        return original(path, encoding="utf-8")

    monkeypatch.setattr(Path, "read_text", read)
    write = MagicMock()
    monkeypatch.setattr(Path, "write_text", write)
    worker.main()
    db.assert_not_called()
    assert PHOTO in write.call_args.args[0]


def test_publish(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(worker, "PUBLIC", tmp_path)
    monkeypatch.setattr(worker.time, "sleep", lambda _: None)
    raw = BytesIO()
    Image.new("RGB", (1600, 800)).save(raw, "JPEG")

    def handle(req: httpx.Request) -> httpx.Response:
        if req.url.path == "/robots.txt":
            return httpx.Response(200, text="User-agent: *\nDisallow: /private")
        if str(req.url) == PAGE:
            return httpx.Response(
                200, content=HTML, headers={"Content-Type": "text/html"}
            )
        assert str(req.url) == PHOTO
        return httpx.Response(
            200, content=raw.getvalue(), headers={"Content-Type": "image/jpeg"}
        )

    row = {
        "slug": "amd-ryzen-5-5600",
        "id": "123",
        "image_url": "/original.webp",
        "model_number": "Ryzen 5 5600",
        "merchant_listings": [{"is_active": True, "product_url": PAGE}],
    }
    db = MagicMock()
    with httpx.Client(transport=httpx.MockTransport(handle)) as client:
        store = worker.StoreClient(client)
        candidate = worker.discover(store, row)
        assert candidate and candidate["image"] == PHOTO
        with pytest.raises(ValueError):
            store.fetch("https://www.startech.com.bd/private")
        with pytest.raises(ValueError):
            worker.publish(db, store, row, candidate)
        candidate["permission"] = "test fixture"
        with pytest.raises(ValueError):
            worker.publish(db, store, row, {**candidate, "image": PHOTO + "?changed"})
        db.table.assert_not_called()
        url = worker.publish(db, store, row, candidate)
        db.table.return_value.update.assert_called_once_with({"image_url": url})
        with Image.open(tmp_path / url.lstrip("/")) as image:
            assert image.format == "WEBP"
            assert image.size == (1000, 500)
        row["image_url"] = url
        assert worker.publish(db, store, row, candidate) == url
        assert db.table.return_value.update.call_count == 1
