"""Ảnh sản phẩm người dùng tải lên (sản phẩm thủ công).

Kiểm tra bằng chữ ký file (magic bytes), không tin phần mở rộng hay Content-Type.
Lưu tại `data/media/products/<product_id>/img-<ngẫu nhiên>.<ext>`.
"""

import base64
import json
import re
import secrets
from pathlib import Path

from reelaff.models import Product

MAX_IMAGES = 10
MAX_BYTES = 5 * 1024 * 1024
SAFE_NAME = re.compile(r"^img-[a-f0-9]{12}\.(jpg|png|webp)$")
MIME = {"jpg": "image/jpeg", "png": "image/png", "webp": "image/webp"}
URL_PREFIX = "/api/products/"


class ImageError(ValueError):
    pass


def sniff(data: bytes) -> str:
    """Trả về 'jpg' | 'png' | 'webp' hoặc ném ImageError."""
    if data[:3] == b"\xff\xd8\xff":
        return "jpg"
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    raise ImageError("Chỉ nhận ảnh JPG, PNG hoặc WEBP")


def images_of(p: Product) -> list[str]:
    try:
        names = json.loads(p.images_json or "[]")
    except ValueError:
        return []
    return [n for n in names if isinstance(n, str) and SAFE_NAME.match(n)]


def image_url(product_id: int, name: str) -> str:
    return f"{URL_PREFIX}{product_id}/images/{name}"


def product_dir(media_root: Path, product_id: int) -> Path:
    return Path(media_root) / "products" / str(product_id)


def save_image(media_root: Path, p: Product, data: bytes) -> str:
    if len(data) > MAX_BYTES:
        raise ImageError(f"Ảnh quá lớn (tối đa {MAX_BYTES // (1024 * 1024)} MB)")
    if not data:
        raise ImageError("File ảnh trống")
    if len(images_of(p)) >= MAX_IMAGES:
        raise ImageError(f"Mỗi sản phẩm tối đa {MAX_IMAGES} ảnh")
    ext = sniff(data)
    name = f"img-{secrets.token_hex(6)}.{ext}"
    folder = product_dir(media_root, p.id)
    folder.mkdir(parents=True, exist_ok=True)
    (folder / name).write_bytes(data)
    set_images(p, [*images_of(p), name])
    return name


def set_images(p: Product, names: list[str]) -> None:
    p.images_json = json.dumps(names)
    # Ảnh đầu tiên làm ảnh đại diện (dùng ở danh sách và video)
    if p.source == "manual":
        p.image_url = image_url(p.id, names[0]) if names else None


def local_image_path(media_root: Path, url_or_name: str | None, product_id: int) -> Path | None:
    """Đường dẫn file nếu là ảnh đã tải lên (URL nội bộ hoặc tên file), ngược lại None."""
    if not url_or_name:
        return None
    name = url_or_name.rsplit("/", 1)[-1] if url_or_name.startswith(URL_PREFIX) else url_or_name
    if not SAFE_NAME.match(name):
        return None
    path = product_dir(media_root, product_id) / name
    return path if path.is_file() else None


def data_url(path: Path) -> str:
    ext = path.suffix.lstrip(".")
    return (
        f"data:{MIME.get(ext, 'image/png')};base64,{base64.b64encode(path.read_bytes()).decode()}"
    )
