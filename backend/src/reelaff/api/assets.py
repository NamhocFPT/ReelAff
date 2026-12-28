"""Thư viện tài nguyên chung: video, ảnh sản phẩm, cảnh nền, nhạc, nhân vật, mẫu tham khảo ở một
chỗ, có nhãn, yêu thích, tìm kiếm và dùng lại (cảnh nền cho cảnh khác, nhạc cho video khác)."""

from __future__ import annotations

import json
import re
import shutil
import unicodedata
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field, field_validator
from sqlmodel import Session, select

from reelaff.api.deps import AppContext, ctx, current_user, get_session
from reelaff.api.stock import refresh_credits
from reelaff.api.storyboard import (
    _back_to_draft,
    _reset_preview,
    download_url,
    ensure_editable,
    media_url,
    owned_scene,
    owned_video,
)
from reelaff.characters import SPECIES, character_out
from reelaff.models import (
    AssetMeta,
    Character,
    Product,
    Reference,
    StockAsset,
    User,
    Video,
    utcnow,
)
from reelaff.products.images import image_url, images_of
from reelaff.stock.store import credit_line

router = APIRouter(prefix="/api/assets", tags=["assets"])
Kind = Literal["video", "product_image", "stock", "music", "character", "reference"]
KIND_LABEL = {
    "video": "Video",
    "product_image": "Ảnh sản phẩm",
    "stock": "Cảnh nền",
    "music": "Nhạc nền",
    "character": "Nhân vật",
    "reference": "Mẫu tham khảo",
}
TAG = re.compile(r"^[\wÀ-ỹ][\wÀ-ỹ \-]{0,23}$", re.UNICODE)
STATUS_LABEL = {
    "draft": "Nháp",
    "rendering": "Đang dựng",
    "ready": "Chờ duyệt",
    "pending_review": "Chờ duyệt",
    "approved": "Đã duyệt",
    "scheduled": "Đã lên lịch",
    "published": "Đã đăng",
    "rejected": "Bỏ",
}


def _norm(s: str) -> str:
    s = unicodedata.normalize("NFD", s.lower().replace("đ", "d"))
    return "".join(ch for ch in s if unicodedata.category(ch) != "Mn")


def _collect(session: Session, user: User) -> list[dict]:
    uid = user.id
    items: list[dict] = []
    videos = session.exec(
        select(Video).where(Video.user_id == uid, Video.deleted_at == None)  # noqa: E711
    ).all()
    for v in videos:
        status_v = getattr(v.status, "value", str(v.status))
        items.append(
            {
                "kind": "video",
                "ref": str(v.id),
                "title": v.title,
                "subtitle": STATUS_LABEL.get(status_v, status_v)
                + (" · lưu trữ" if v.archived else ""),
                "thumb": None,
                "url": download_url(v),
                "link": f"/videos/{v.id}",
                "created_at": v.created_at.isoformat(),
                "meta": {"aspect": v.aspect, "status": status_v, "archived": v.archived},
            }
        )
        if v.music_path:
            items.append(
                {
                    "kind": "music",
                    "ref": str(v.id),
                    "title": v.music_name or v.music_path,
                    "subtitle": f"Trong video: {v.title}",
                    "thumb": None,
                    "url": media_url(v.id, v.music_path),
                    "link": f"/videos/{v.id}/edit",
                    "created_at": v.created_at.isoformat(),
                    "meta": {"video_id": v.id},
                }
            )
    for p in session.exec(select(Product).where(Product.user_id == uid)).all():
        for name in images_of(p):
            items.append(
                {
                    "kind": "product_image",
                    "ref": f"{p.id}:{name}",
                    "title": p.name,
                    "subtitle": "Ảnh bạn tải lên",
                    "thumb": image_url(p.id, name),
                    "url": image_url(p.id, name),
                    "link": "/products",
                    "created_at": p.created_at.isoformat(),
                    "meta": {"product_id": p.id},
                }
            )
        if p.image_url:
            items.append(
                {
                    "kind": "product_image",
                    "ref": f"{p.id}:shopee",
                    "title": p.name,
                    "subtitle": "Ảnh từ Shopee",
                    "thumb": p.image_url,
                    "url": p.image_url,
                    "link": "/products",
                    "created_at": p.created_at.isoformat(),
                    "meta": {"product_id": p.id},
                }
            )
    for a in session.exec(select(StockAsset).where(StockAsset.user_id == uid)).all():
        url = f"/api/stock/files/{a.file_name}"
        items.append(
            {
                "kind": "stock",
                "ref": str(a.id),
                "title": a.query or ("Video nền" if a.kind == "video" else "Ảnh nền"),
                "subtitle": credit_line(a),
                "thumb": url if a.kind == "image" else None,
                "url": url,
                "link": a.page_url or None,
                "created_at": a.created_at.isoformat(),
                "meta": {
                    "media": a.kind,
                    "width": a.width,
                    "height": a.height,
                    "duration": a.duration,
                    "provider": a.provider,
                    "license": a.license,
                },
            }
        )
    chars = session.exec(
        select(Character).where(Character.user_id == uid, Character.archived == False)  # noqa: E712
    ).all()
    for ch in chars:
        items.append(
            {
                "kind": "character",
                "ref": str(ch.id),
                "title": ch.name,
                "subtitle": SPECIES.get(ch.species, (ch.species,))[0]
                + (" · người dẫn" if ch.is_host else ""),
                "thumb": None,
                "url": None,
                "link": "/characters",
                "created_at": ch.created_at.isoformat(),
                "meta": {"character": character_out(ch)},
            }
        )
    for r in session.exec(select(Reference).where(Reference.user_id == uid)).all():
        items.append(
            {
                "kind": "reference",
                "ref": str(r.id),
                "title": r.title or "Mẫu tham khảo",
                "subtitle": r.attribution or r.source_kind,
                "thumb": None,
                "url": None,
                "link": "/references",
                "created_at": r.created_at.isoformat(),
                "meta": {"source_kind": r.source_kind, "source_url": r.source_url},
            }
        )
    return items


def _metas(session: Session, user: User) -> dict[tuple[str, str], AssetMeta]:
    rows = session.exec(select(AssetMeta).where(AssetMeta.user_id == user.id)).all()
    return {(m.kind, m.ref): m for m in rows}


def _meta(session: Session, user: User, kind: str, ref: str) -> AssetMeta:
    m = session.exec(
        select(AssetMeta).where(
            AssetMeta.user_id == user.id, AssetMeta.kind == kind, AssetMeta.ref == ref
        )
    ).first()
    return m or AssetMeta(user_id=user.id, kind=kind, ref=ref)


def _with_meta(item: dict, m: AssetMeta | None) -> dict:
    return {
        **item,
        "kind_label": KIND_LABEL[item["kind"]],
        "tags": json.loads(m.tags_json) if m else [],
        "favorite": bool(m and m.favorite),
        "use_count": m.use_count if m else 0,
    }


@router.get("")
def list_assets(
    kind: Kind | None = None,
    q: str = Query(default="", max_length=80),
    tag: str = Query(default="", max_length=24),
    favorite: bool = False,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
) -> dict:
    metas = _metas(session, user)
    all_items = [_with_meta(i, metas.get((i["kind"], i["ref"]))) for i in _collect(session, user)]
    counts = {k: 0 for k in KIND_LABEL}
    tags: dict[str, int] = {}
    for i in all_items:
        counts[i["kind"]] += 1
        for t in i["tags"]:
            tags[t] = tags.get(t, 0) + 1
    needle = _norm(q.strip())
    out = [
        i
        for i in all_items
        if (kind is None or i["kind"] == kind)
        and (not favorite or i["favorite"])
        and (not tag or tag in i["tags"])
        and (not needle or needle in _norm(" ".join([i["title"], i["subtitle"], *i["tags"]])))
    ]
    # mới nhất trước, mục yêu thích lên đầu (sort ổn định)
    out.sort(key=lambda i: i["created_at"], reverse=True)
    out.sort(key=lambda i: not i["favorite"])
    return {
        "items": out[:300],
        "total": len(out),
        "counts": counts,
        "kinds": [{"id": k, "label": v} for k, v in KIND_LABEL.items()],
        "tags": [{"tag": t, "count": n} for t, n in sorted(tags.items(), key=lambda x: -x[1])],
    }


class MetaIn(BaseModel):
    tags: list[str] = Field(default_factory=list, max_length=8)
    favorite: bool = False

    @field_validator("tags")
    @classmethod
    def _tags(cls, v: list[str]) -> list[str]:
        out: list[str] = []
        for t in v:
            t = re.sub(r"\s+", " ", t.strip().lstrip("#"))
            if not t:
                continue
            if not TAG.match(t):
                raise ValueError("Nhãn chỉ gồm chữ, số, dấu cách, gạch ngang (tối đa 24 ký tự)")
            if t.lower() not in [x.lower() for x in out]:
                out.append(t)
        return out


def _exists(session: Session, user: User, kind: str, ref: str) -> bool:
    return any(i["kind"] == kind and i["ref"] == ref for i in _collect(session, user))


@router.put("/{kind}/{ref}")
def save_meta(
    kind: Kind,
    ref: str,
    body: MetaIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
) -> dict:
    if not _exists(session, user, kind, ref):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy tài nguyên")
    m = _meta(session, user, kind, ref)
    m.tags_json = json.dumps(body.tags, ensure_ascii=False)
    m.favorite = body.favorite
    m.updated_at = utcnow()
    session.add(m)
    session.commit()
    return {"kind": kind, "ref": ref, "tags": body.tags, "favorite": body.favorite}


def _used(session: Session, user: User, kind: str, ref: str) -> None:
    m = _meta(session, user, kind, ref)
    m.use_count += 1
    m.last_used_at = utcnow()
    session.add(m)


class UseStockIn(BaseModel):
    scene_id: int


@router.post("/stock/{asset_id}/use")
def use_stock(
    asset_id: int,
    body: UseStockIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
) -> dict:
    """Dùng lại một cảnh nền đã tải (không tải lại, không tốn lượt API) cho cảnh khác."""
    asset = session.get(StockAsset, asset_id)
    if asset is None or asset.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy cảnh nền")
    scene, video = owned_scene(session, user, body.scene_id)
    ensure_editable(session, video)
    if scene.background_id != asset.id:
        scene.background_id = asset.id
        _reset_preview(scene)
        _back_to_draft(video)
        scene.updated_at = utcnow()
        session.add(scene)
        refresh_credits(session, video)
    _used(session, user, "stock", str(asset.id))
    session.commit()
    return {"ok": True, "video_id": video.id, "scene_id": scene.id}


class UseMusicIn(BaseModel):
    video_id: int


@router.post("/music/{source_id}/use")
def use_music(
    source_id: int,
    body: UseMusicIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    """Chép nhạc nền của một video sang video khác (bạn đã tải nhạc này lên trước đó)."""
    src, _ = owned_video(session, user, source_id)
    if not src.music_path:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Video này không có nhạc nền")
    dst, _ = owned_video(session, user, body.video_id)
    if dst.id == src.id:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Chọn một video khác")
    ensure_editable(session, dst)
    src_file = c.pipeline.media_dir(src.id) / src.music_path
    if not src_file.exists():
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không còn file nhạc trên máy")
    folder = c.pipeline.media_dir(dst.id)
    if dst.music_path:
        (folder / dst.music_path).unlink(missing_ok=True)
    shutil.copyfile(src_file, folder / src.music_path)
    dst.music_path, dst.music_name, dst.music_volume = (
        src.music_path,
        src.music_name,
        src.music_volume,
    )
    _back_to_draft(dst)
    session.add(dst)
    _used(session, user, "music", str(src.id))
    session.commit()
    return {"ok": True, "video_id": dst.id}
