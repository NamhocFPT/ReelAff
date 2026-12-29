"""Cảnh nền: gợi ý từ khoá, tìm trên Pexels / Pixabay, chọn cho cảnh (tải về + ghi công)."""

import re
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlmodel import Session, select

from reelaff.api.deps import (
    AppContext,
    claude_client,
    ctx,
    current_user,
    get_session,
    load_credentials,
)
from reelaff.api.storyboard import (
    _back_to_draft,
    _reset_preview,
    ensure_editable,
    owned_scene,
    owned_video,
    storyboard_out,
)
from reelaff.integrations_check import explain_stock
from reelaff.models import IntegrationProvider, Scene, StockAsset, User, Video, utcnow
from reelaff.stock.keywords import suggest_keywords
from reelaff.stock.providers import KINDS, StockError, make_provider
from reelaff.stock.store import SAFE_NAME, credit_line, download, stock_dir

router = APIRouter(prefix="/api", tags=["stock"])

Provider = Literal["pexels", "pixabay"]
Kind = Literal["video", "image"]
CREDIT_PREFIX = "Cảnh nền: "
_CREDIT_BLOCK = re.compile(r"(?m)\n*^Cảnh nền: [^\n]*$")


class PickIn(BaseModel):
    provider: Provider
    item_id: str = Field(min_length=1, max_length=20, pattern=r"^[0-9]+$")
    kind: Kind
    query: str = Field(default="", max_length=80)


def _media_root(c: AppContext):
    return c.pipeline.media_root  # type: ignore[union-attr]


def _provider(session: Session, c: AppContext, user: User, name: str):
    creds = load_credentials(session, c, user, IntegrationProvider(name))
    if creds is None:
        label = "Pexels" if name == "pexels" else "Pixabay"
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            {
                "code": f"{name}_not_connected",
                "message": f"Chưa có API key {label}. Vào Cài đặt → Kho cảnh nền để nhập.",
            },
        )
    return make_provider(name, creds.secret, c.http_factory())


def _stock_error(name: str, e: StockError) -> HTTPException:
    code, message, hint = explain_stock(name, e)
    return HTTPException(
        status.HTTP_502_BAD_GATEWAY,
        {"code": f"{name}_{code}", "message": f"{message}. {hint}", "raw": str(e)},
    )


def refresh_credits(session: Session, video: Video) -> None:
    """Ghi công tác giả cảnh nền ở cuối mô tả bài đăng (Pexels khuyến khích ghi nguồn)."""
    scenes = session.exec(select(Scene).where(Scene.video_id == video.id)).all()
    ids = [s.background_id for s in scenes if s.background_id]
    credits: list[str] = []
    for asset_id in ids:
        asset = session.get(StockAsset, asset_id)
        line = credit_line(asset) if asset else None
        if line and line not in credits:
            credits.append(line)
    from reelaff.music.library import with_music_credit

    base = _CREDIT_BLOCK.sub("", with_music_credit(video.caption or "", "")).rstrip()
    if credits:
        block = CREDIT_PREFIX + ", ".join(credits)
        base = f"{base}\n\n{block}" if base else block
    # dòng ghi công nhạc luôn ở cuối cùng
    video.caption = with_music_credit(base, video.music_credit)
    session.add(video)


@router.get("/stock/providers")
def providers(
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> list[dict]:
    return [
        {
            "provider": p.value,
            "connected": load_credentials(session, c, user, p) is not None,
        }
        for p in (IntegrationProvider.PEXELS, IntegrationProvider.PIXABAY)
    ]


@router.get("/scenes/{scene_id}/stock-keywords")
def scene_keywords(
    scene_id: int,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    scene, video = owned_scene(session, user, scene_id)
    product = owned_video(session, user, video.id)[1]
    suggester = (
        c.keyword_suggester_factory(claude_client(session, c, user))
        if c.keyword_suggester_factory
        else None
    )
    words, source = suggest_keywords(scene.visual, scene.narration, product.name, suggester)
    return {"keywords": words, "source": source}


@router.get("/stock/search")
def search(
    provider: Provider,
    q: str = Query(min_length=2, max_length=80),
    kind: Kind = "video",
    page: int = Query(default=1, ge=1, le=20),
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    client = _provider(session, c, user, provider)
    try:
        items = client.search(q.strip(), kind, page)
    except StockError as e:
        raise _stock_error(provider, e) from e
    return {"items": [i.public() for i in items], "page": page}


@router.post("/scenes/{scene_id}/background")
def pick_background(
    scene_id: int,
    body: PickIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    if body.kind not in KINDS:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Loại không hợp lệ")
    scene, video = owned_scene(session, user, scene_id)
    ensure_editable(session, video)
    client = _provider(session, c, user, body.provider)
    try:
        item = client.get(body.item_id, body.kind)  # lấy lại theo id, không tin URL từ trình duyệt
        asset, _cached = download(session, user, c.http_factory(), _media_root(c), item, body.query)
    except StockError as e:
        raise _stock_error(body.provider, e) from e
    if scene.background_id != asset.id:
        scene.background_id = asset.id
        _reset_preview(scene)
        _back_to_draft(video)
    scene.updated_at = utcnow()
    session.add(scene)
    refresh_credits(session, video)
    session.commit()
    return storyboard_out(session, video, owned_video(session, user, video.id)[1])


@router.delete("/scenes/{scene_id}/background")
def clear_background(
    scene_id: int,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
) -> dict:
    scene, video = owned_scene(session, user, scene_id)
    ensure_editable(session, video)
    if scene.background_id is not None:
        scene.background_id = None
        _reset_preview(scene)
        _back_to_draft(video)
        scene.updated_at = utcnow()
        session.add(scene)
        refresh_credits(session, video)
        session.commit()
    return storyboard_out(session, video, owned_video(session, user, video.id)[1])


@router.get("/stock/files/{name}")
def stock_file(
    name: str,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
):
    if not SAFE_NAME.match(name):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy file")
    asset = session.exec(
        select(StockAsset).where(StockAsset.file_name == name, StockAsset.user_id == user.id)
    ).first()
    path = stock_dir(_media_root(c)) / name
    if asset is None or not path.exists():
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy file")
    return FileResponse(path, media_type="video/mp4" if asset.kind == "video" else None)


class AutoBgIn(BaseModel):
    provider: Literal["auto", "pixabay", "pexels"] = "auto"
    replace: bool = False  # True: thay cả cảnh đã có nền


@router.post("/videos/{video_id}/auto-backgrounds")
def auto_pick_backgrounds(
    video_id: int,
    body: AutoBgIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    """Nút "Tự chọn cảnh nền cho tất cả cảnh" ở trang Phân cảnh."""
    from reelaff.stock.auto_pick import auto_backgrounds

    video, product = owned_video(session, user, video_id)
    ensure_editable(session, video)
    before = {
        s.id: s.background_id
        for s in session.exec(select(Scene).where(Scene.video_id == video.id)).all()
    }
    suggester = (
        c.keyword_suggester_factory(claude_client(session, c, user))
        if c.keyword_suggester_factory
        else None
    )
    res = auto_backgrounds(
        session,
        c,
        user,
        video,
        body.provider,
        replace=body.replace,
        product_name=product.name if product else (video.title or ""),
        suggester=suggester,
    )
    if res.errors and not res.picked:
        code = "stock_not_connected" if res.errors[0].startswith("Chưa có khoá") else "stock_none"
        raise HTTPException(status.HTTP_409_CONFLICT, {"code": code, "message": res.note()})
    changed = False
    for s in session.exec(select(Scene).where(Scene.video_id == video.id)).all():
        if before.get(s.id) != s.background_id:
            _reset_preview(s)
            s.updated_at = utcnow()
            session.add(s)
            changed = True
    if changed:
        _back_to_draft(video)
    refresh_credits(session, video)
    session.commit()
    out = storyboard_out(session, video, owned_video(session, user, video.id)[1])
    return {
        **out,
        "auto_background": {"picked": res.picked, "skipped": res.skipped, "note": res.note()},
    }
