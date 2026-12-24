"""Tự chọn cảnh nền cho mọi cảnh của một video (Pexels / Pixabay, chỉ API chính thức).

- Bỏ qua cảnh lấy ảnh sản phẩm thật làm trọng tâm (ảnh thật luôn rõ, không bị nền tranh chỗ).
- Mỗi cảnh: gợi ý từ khoá tiếng Anh -> tìm video (rồi ảnh) -> chọn mục chưa dùng trong video
  (ưu tiên khung dọc) -> tải về máy (không hotlink) -> ghi công vào mô tả bài đăng.
- Lỗi kho (sai khoá, hết lượt, mạng) không làm hỏng video: trả về ghi chú để hiện cho người dùng.
"""

from dataclasses import dataclass, field

from sqlmodel import Session, select

from reelaff.models import IntegrationProvider, Scene, StockAsset, User, Video
from reelaff.stock.keywords import suggest_keywords
from reelaff.stock.providers import StockError, make_provider
from reelaff.stock.store import download

MODES = ("off", "auto", "pixabay", "pexels")
MODE_LABEL = {"off": "Tắt", "auto": "Tự động", "pixabay": "Pixabay", "pexels": "Pexels"}
# Cảnh có ảnh sản phẩm thật làm trọng tâm: không đặt cảnh nền
PHOTO_FOCUS = ("san_pham", "diem_noi_bat", "so_sanh", "cta", "classic")
NAME = {"pexels": "Pexels", "pixabay": "Pixabay"}


@dataclass
class AutoBgResult:
    picked: int = 0
    skipped: int = 0  # cảnh sản phẩm / đã có nền
    provider: str | None = None
    errors: list[str] = field(default_factory=list)

    def note(self) -> str:
        if self.provider is None:
            if self.errors:
                return self.errors[0]
            return "Các cảnh đều đã có nền hoặc là cảnh ảnh sản phẩm"
        msg = f"Cảnh nền: {self.picked} cảnh ({NAME[self.provider]})"
        if self.errors:
            msg += f" — {self.errors[0]}"
        return msg


def connected_stock(session: Session, c, user: User, mode: str) -> list[tuple[str, str]]:
    """[(tên kho, khoá)] theo thứ tự thử. auto: Pexels trước (nhiều video dọc), rồi Pixabay."""
    from reelaff.api.deps import load_credentials

    order = {"auto": ["pexels", "pixabay"], "pexels": ["pexels"], "pixabay": ["pixabay"]}
    out = []
    for name in order.get(mode, []):
        creds = load_credentials(session, c, user, IntegrationProvider(name))
        if creds is not None:
            out.append((name, creds.secret))
    return out


def _used(session: Session, video: Video) -> set[tuple[str, str]]:
    ids = [
        s.background_id
        for s in session.exec(select(Scene).where(Scene.video_id == video.id)).all()
        if s.background_id
    ]
    used = set()
    for i in ids:
        a = session.get(StockAsset, i)
        if a:
            used.add((a.provider, a.external_id))
    return used


def auto_backgrounds(
    session: Session,
    c,
    user: User,
    video: Video,
    mode: str = "auto",
    replace: bool = False,
    product_name: str = "",
    suggester=None,
) -> AutoBgResult:
    """Đặt cảnh nền cho các cảnh còn trống (replace=True: thay cả cảnh đã có). Không commit."""
    res = AutoBgResult()
    if mode == "off":
        return res
    stores = connected_stock(session, c, user, mode)
    if not stores:
        label = "Pexels/Pixabay" if mode == "auto" else NAME[mode]
        res.errors.append(f"Chưa có khoá {label} — thêm ở Cài đặt → Video")
        return res
    scenes = session.exec(
        select(Scene).where(Scene.video_id == video.id).order_by(Scene.position)
    ).all()
    used = _used(session, video)
    http = c.http_factory()
    clients = [make_provider(n, k, http) for n, k in stores]
    eligible = 0
    for scene in scenes:
        if scene.template.value in PHOTO_FOCUS or (scene.background_id and not replace):
            res.skipped += 1
            continue
        eligible += 1
        words, _ = suggest_keywords(scene.visual, scene.narration, product_name, suggester)
        asset = None
        for client in clients:
            for kind in ("video", "image"):
                for q in words:
                    try:
                        items = client.search(q, kind)
                    except StockError as e:
                        msg = f"{NAME[client.name]}: {e}"
                        if msg not in res.errors:
                            res.errors.append(msg)
                        items = []
                        break
                    fresh = [i for i in items if (i.provider, i.id) not in used and i.download_url]
                    if not fresh:
                        continue
                    item = sorted(fresh, key=lambda i: not i.portrait)[0]
                    try:
                        asset, _ = download(session, user, http, c.pipeline.media_root, item, q)
                    except StockError as e:
                        res.errors.append(f"{NAME[client.name]}: {e}")
                        continue
                    used.add((item.provider, item.id))
                    res.provider = res.provider or client.name
                    break
                if asset:
                    break
            if asset:
                break
        if asset:
            scene.background_id = asset.id
            session.add(scene)
            res.picked += 1
    if eligible and not res.picked and not res.errors:
        res.errors.append("Không tìm được cảnh nền hợp")
    return res
