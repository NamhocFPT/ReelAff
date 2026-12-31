"""Học từ video mẫu: phân tích link YouTube / file / lời thoại / video của mình thành
"Mẫu tham khảo", rồi áp dụng cấu trúc hoặc xoay mới nội dung theo giọng kênh."""

import json
import logging
import re
import secrets
import shutil
from pathlib import Path
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, Field, model_validator
from sqlmodel import Session, select

from reelaff.ai.llm import AIError, AIRateLimitedError
from reelaff.api.deps import (
    AppContext,
    ai_client,
    ctx,
    current_user,
    get_session,
    load_credentials,
    make_llm,
)
from reelaff.api.ideas import _persona, owned_product
from reelaff.api.storyboard import owned_video
from reelaff.ideas.main_content import ai_main, rules_main, rules_retell
from reelaff.models import IntegrationProvider, Reference, Scene, StockAsset, User
from reelaff.references.analysis import (
    LINK_BLOCKED,
    MAX_RUN,
    PLATFORM_NAME,
    AnalysisOut,
    Originality,
    ai_analysis_media,
    ai_analysis_text,
    classify_link,
    detect_cuts,
    drop_copied,
    length_for,
    longest_common_run,
    oembed_meta,
    own_video_transcript,
    pacing,
    probe_duration,
    rules_analysis,
    structure_brief,
    transcribe_local,
    youtube_url,
)
from reelaff.references.engage import (
    BLAND,
    DNA,
    MARGIN,
    RULES,
    Engage,
    Style,
    bland_hits,
    extract_dna,
    judge_engage,
    merge_locked,
    mode_notes,
    regen_notes,
    rules_dna,
    rules_engage,
    score,
)
from reelaff.references.fidelity import (
    Core,
    Fidelity,
    caption_mentions,
    check,
    content_caption,
    extract_core,
    remix_notes,
    rules_core,
)

log = logging.getLogger(__name__)
router = APIRouter(prefix="/api/references", tags=["references"])

MAX_UPLOAD = 200 * 1024 * 1024
VIDEO_EXT = {".mp4": "mp4", ".mov": "mov", ".webm": "webm", ".m4v": "mp4"}
GEMINI_NOTE = (
    "Video / lời thoại được gửi tới Google Gemini để phân tích. Với gói miễn phí, Google có thể "
    "dùng nội dung để cải thiện sản phẩm — không gửi video có thông tin cá nhân."
)


def _gemini(session: Session, c: AppContext, user: User):
    """Gemini của người dùng (cần cho "xem" video). None khi chưa có khoá."""
    creds = load_credentials(session, c, user, IntegrationProvider.GEMINI)
    from reelaff.ledger import blocked_by_budget, metered

    llm = make_llm(c, "gemini", creds.secret) if creds else None
    if llm is None or not hasattr(llm, "parse_media") or blocked_by_budget(session, user.id):
        return None
    return metered(llm, c.engine, user.id)


def _err(e: Exception) -> str:
    if isinstance(e, AIRateLimitedError):
        return f"Đã chạm giới hạn miễn phí của Gemini, thử lại sau {e.seconds} giây."
    return (str(e) if isinstance(e, AIError) else "không gọi được AI")[:240]


def ref_out(r: Reference) -> dict:
    a = json.loads(r.analysis_json or "{}")
    return {
        "id": r.id,
        "title": r.title,
        "source_kind": r.source_kind,
        "source_url": r.source_url,
        "attribution": r.attribution,
        "transcript": r.transcript,
        "duration_s": r.duration_s,
        "cuts": r.cuts,
        "pacing": pacing(r.transcript, r.duration_s, r.cuts),
        "segments": a.get("segments") or [],
        "analysis": a,
        "provider": r.provider,
        "note": r.note,
        "video_id": r.video_id,
        "own_footage": r.own_footage and r.footage_asset_id is not None,
        "created_at": r.created_at.isoformat(),
    }


def _full_transcript(pasted: str, a: AnalysisOut) -> str:
    if pasted.strip():
        return pasted.strip()
    raw = (a.transcript or "").strip()
    segs = [s.text.strip() for s in (a.segments or []) if s.text.strip()]
    if not segs:
        return raw
    joined = "\n".join(segs)
    if not raw or len(joined.split()) >= len(raw.split()) * 0.85:
        return joined
    return raw


def _save(
    session: Session,
    user: User,
    a: AnalysisOut,
    *,
    kind: str,
    provider: str,
    url: str = "",
    attribution: str = "",
    transcript: str = "",
    duration: float | None = None,
    cuts: int | None = None,
    note: str = "",
    video_id: int | None = None,
) -> Reference:
    text = _full_transcript(transcript, a)
    data = a.model_dump()
    data.pop("transcript", None)
    r = Reference(
        user_id=user.id,
        title=(a.title or "Video mẫu")[:160],
        source_kind=kind,
        source_url=url[:500],
        attribution=attribution[:200],
        transcript=text[:20000],
        duration_s=duration or a.duration_estimate,
        cuts=cuts if cuts is not None else a.cuts_estimate,
        analysis_json=json.dumps(data, ensure_ascii=False),
        provider=provider,
        note=note[:400],
        video_id=video_id,
    )
    session.add(r)
    session.commit()
    session.refresh(r)
    return r


def _analyze_text(session, c, user, transcript: str, meta: dict, duration=None, cuts=None):
    """-> (analysis, provider, note) — AI nếu có khoá, không thì phân tích bằng luật."""
    llm = ai_client(session, c, user)
    if llm is not None:
        try:
            return ai_analysis_text(llm, transcript, meta), llm.provider, ""
        except Exception as e:  # noqa: BLE001
            log.warning("AI lỗi khi phân tích video mẫu: %s", e)
            note = f"AI lỗi: {_err(e)} — đang phân tích bằng luật."
    else:
        note = "Chưa có khoá AI — phân tích bằng luật. Thêm khoá Gemini để AI nhận xét chi tiết."
    return rules_analysis(transcript, meta.get("title", ""), duration, cuts), "rules", note


@router.get("")
def list_refs(
    user: User = Depends(current_user), session: Session = Depends(get_session)
) -> list[dict]:
    rows = session.exec(
        select(Reference).where(Reference.user_id == user.id).order_by(Reference.id.desc())
    ).all()
    return [ref_out(r) for r in rows]


def owned_ref(session: Session, user: User, ref_id: int) -> Reference:
    r = session.get(Reference, ref_id)
    if r is None or r.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy mẫu tham khảo")
    return r


@router.get("/{ref_id}")
def get_ref(
    ref_id: int, user: User = Depends(current_user), session: Session = Depends(get_session)
) -> dict:
    return ref_out(owned_ref(session, user, ref_id))


@router.delete("/{ref_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_ref(
    ref_id: int, user: User = Depends(current_user), session: Session = Depends(get_session)
) -> None:
    session.delete(owned_ref(session, user, ref_id))
    session.commit()


class LinkIn(BaseModel):
    url: str = Field(min_length=8, max_length=500)
    transcript: str = Field(default="", max_length=20000)


@router.post("/link")
def from_link(
    body: LinkIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    kind = classify_link(body.url)
    if kind == "invalid":
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Link không hợp lệ")
    http = c.http_factory()
    if kind == "youtube":
        url = youtube_url(body.url)
        if not url:
            raise HTTPException(
                status.HTTP_422_UNPROCESSABLE_CONTENT, "Không nhận ra ID video YouTube trong link"
            )
        meta = oembed_meta(http, "youtube", url)
        attribution = " · ".join(x for x in (meta.get("author"), "YouTube") if x)
        gem = _gemini(session, c, user)
        if gem is not None:
            try:
                a = ai_analysis_media(gem, meta, youtube=url, transcript=body.transcript)
                return {
                    **ref_out(
                        _save(
                            session,
                            user,
                            a,
                            kind="youtube",
                            provider="gemini",
                            url=url,
                            attribution=attribution,
                            transcript=body.transcript,
                            note=GEMINI_NOTE,
                        )
                    ),
                    "needs_transcript": False,
                }
            except Exception as e:  # noqa: BLE001
                log.warning("Gemini không xem được video YouTube: %s", e)
                why = f"Gemini không xem được video này ({_err(e)})."
        else:
            why = "Đọc video YouTube cần khoá Gemini (Cài đặt → Kết nối)."
        if not body.transcript.strip():
            return {
                "needs_transcript": True,
                "kind": kind,
                "meta": meta,
                "message": f"{why} Hãy dán lời thoại / phụ đề của video.",
            }
        a, provider, note = _analyze_text(session, c, user, body.transcript, meta)
        return {
            **ref_out(
                _save(
                    session,
                    user,
                    a,
                    kind="youtube",
                    provider=provider,
                    url=url,
                    attribution=attribution,
                    transcript=body.transcript,
                    note=note or why,
                )
            ),
            "needs_transcript": False,
        }
    # Facebook / TikTok / Instagram / Shopee / trang khác: không tải hay cào video
    meta = oembed_meta(http, kind, body.url) if kind == "tiktok" else {}
    name = PLATFORM_NAME.get(kind, "Trang này")
    if not body.transcript.strip():
        return {
            "needs_transcript": True,
            "kind": kind,
            "meta": meta,
            "message": LINK_BLOCKED.format(name=name),
        }
    a, provider, note = _analyze_text(session, c, user, body.transcript, meta)
    attribution = " · ".join(x for x in (meta.get("author"), PLATFORM_NAME.get(kind, "")) if x)
    return {
        **ref_out(
            _save(
                session,
                user,
                a,
                kind=kind,
                provider=provider,
                url=body.url,
                attribution=attribution,
                transcript=body.transcript,
                note=note,
            )
        ),
        "needs_transcript": False,
    }


class TranscriptIn(BaseModel):
    transcript: str = Field(min_length=20, max_length=20000)
    title: str = Field(default="", max_length=160)
    source_url: str = Field(default="", max_length=500)


@router.post("/transcript")
def from_transcript(
    body: TranscriptIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    a, provider, note = _analyze_text(session, c, user, body.transcript, {"title": body.title})
    if body.title:
        a.title = body.title
    return ref_out(
        _save(
            session,
            user,
            a,
            kind="transcript",
            provider=provider,
            url=body.source_url,
            transcript=body.transcript,
            note=note,
        )
    )


@router.post("/upload")
async def from_upload(
    file: Annotated[UploadFile, File(description="MP4 / MOV / WEBM, tối đa 200 MB")],
    transcript: Annotated[str, Form(max_length=20000)] = "",
    own_footage: Annotated[bool, Form()] = False,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    ext = Path(file.filename or "").suffix.lower()
    if ext not in VIDEO_EXT:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT, "Chỉ nhận file video MP4, MOV hoặc WEBM"
        )
    folder = Path(c.settings.data_dir) / "media" / "references"
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / f"tmp-{secrets.token_hex(6)}{ext}"
    size = 0
    try:
        with path.open("wb") as out:
            while chunk := await file.read(1024 * 1024):
                size += len(chunk)
                if size > MAX_UPLOAD:
                    raise HTTPException(
                        status.HTTP_422_UNPROCESSABLE_CONTENT, "Video quá lớn (tối đa 200 MB)"
                    )
                out.write(chunk)
        name = (file.filename or "video")[:120]
        # Chạy ngoài vòng sự kiện: trang khác vẫn tải được trong lúc phân tích (1–2 phút).
        out = await run_in_threadpool(_analyze_upload, path, name, transcript, user, session, c)
        if own_footage:
            out = keep_own_footage(session, c, user, out["id"], path, name)
        return out
    finally:
        path.unlink(missing_ok=True)  # không giữ video gốc: chỉ học cấu trúc


def keep_own_footage(
    session: Session, c: AppContext, user: User, ref_id: int, path: Path, name: str
) -> dict:
    """Bạn xác nhận video do mình quay / có quyền dùng -> giữ file để dùng lại cảnh quay."""
    r = owned_ref(session, user, ref_id)
    stock = Path(c.settings.data_dir) / "media" / "stock"
    stock.mkdir(parents=True, exist_ok=True)
    file_name = f"own-{user.id}-{r.id}-{secrets.token_hex(4)}{path.suffix.lower()}"
    shutil.copyfile(path, stock / file_name)
    asset = StockAsset(
        user_id=user.id,
        provider="own",
        external_id=f"ref-{r.id}",
        kind="video",
        file_name=file_name,
        duration=r.duration_s,
        author="Video của bạn",
        license="Bạn xác nhận có quyền sử dụng",
        query=name[:80],
    )
    session.add(asset)
    session.flush()
    r.own_footage, r.footage_asset_id = True, asset.id
    session.add(r)
    session.commit()
    return ref_out(r)


def _analyze_upload(
    path: Path, name: str, transcript: str, user: User, session: Session, c: AppContext
) -> dict:
    """Phần chậm (ffmpeg, Gemini, chuyển giọng nói): chạy trong luồng riêng, không chặn máy chủ."""
    duration, cuts = probe_duration(path), detect_cuts(path)
    if duration is None:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Không đọc được file video này")
    gem = _gemini(session, c, user)
    if gem is not None:
        try:
            a = ai_analysis_media(gem, {"title": name}, file_path=str(path), transcript=transcript)
            return ref_out(
                _save(
                    session,
                    user,
                    a,
                    kind="upload",
                    provider="gemini",
                    attribution=name,
                    transcript=transcript,
                    duration=duration,
                    cuts=cuts,
                    note=GEMINI_NOTE,
                )
            )
        except Exception as e:  # noqa: BLE001
            log.warning("Gemini không xem được file video: %s", e)
            why = f"Gemini không xem được file ({_err(e)})."
    else:
        why = ""
    text = transcript.strip() or (transcribe_local(path) or "")
    if not text:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            f"{why} Chưa có cách chuyển giọng nói thành chữ trên máy — thêm khoá Gemini, "
            "hoặc dán lời thoại cùng file.".strip(),
        )
    a, provider, note = _analyze_text(session, c, user, text, {"title": name}, duration, cuts)
    return ref_out(
        _save(
            session,
            user,
            a,
            kind="upload",
            provider=provider,
            attribution=name,
            transcript=text,
            duration=duration,
            cuts=cuts,
            note=" ".join(x for x in (why, note) if x),
        )
    )


@router.post("/own/{video_id}")
def from_own_video(
    video_id: int,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    video, _ = owned_video(session, user, video_id)
    scenes = session.exec(
        select(Scene).where(Scene.video_id == video.id).order_by(Scene.position)
    ).all()
    text, duration, cuts = own_video_transcript(scenes)
    if len(text) < 20:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT, "Video chưa có lời đọc để phân tích"
        )
    a, provider, note = _analyze_text(
        session, c, user, text, {"title": video.title or ""}, duration, cuts
    )
    return ref_out(
        _save(
            session,
            user,
            a,
            kind="own_video",
            provider=provider,
            attribution="Video của bạn",
            transcript=text,
            duration=duration,
            cuts=cuts,
            note=note,
            video_id=video.id,
        )
    )


class ApplyIn(BaseModel):
    mode: Literal["structure", "remix"] = "structure"
    product_id: int | None = None
    topic: str = Field(default="", max_length=160)
    # Xoay mới: Bám sát (mặc định) | Cân bằng | Sáng tạo
    style: Style = "close"
    # Sửa vài chỗ: bản trước + chỉ số câu cần viết lại (các câu khác giữ nguyên)
    prev: list[str] = Field(default_factory=list, max_length=20)
    regen: list[int] = Field(default_factory=list, max_length=20)
    # Số lần AI tự viết lại khi bản đầu lạc ý / trùng lời gốc / chưa cuốn hút. Mỗi lần thêm
    # ~3 lần gọi AI (viết + chấm ý chính + chấm cuốn hút) nên mặc định chỉ 1.
    max_rewrites: int = Field(default=1, ge=0, le=3)

    @model_validator(mode="after")
    def _need(self):
        if self.mode == "structure" and not self.product_id and not self.topic.strip():
            raise ValueError("Chọn sản phẩm hoặc nhập chủ đề để áp dụng cấu trúc")
        return self


def _fixed(persona, content) -> tuple[str, ...]:
    """Câu mở / câu kết cố định do máy thêm vào: không phải câu AI vừa viết lại."""
    return (persona.opening or "", content.narration[-1] if content.narration else "")


def ref_dna(session: Session, r: Reference, a: dict, llm) -> tuple[DNA, Engage, str]:
    """ADN cuốn hút + điểm cuốn hút của bản gốc (AI rút một lần rồi lưu lại)."""
    cached, sc = a.get("dna"), a.get("dna_score")
    if (
        isinstance(cached, dict)
        and isinstance(sc, dict)
        and (cached.get("_by") != "rules" or llm is None)
    ):
        try:
            return (
                DNA(**{k: v for k, v in cached.items() if k != "_by"}),
                Engage(**sc),
                cached.get("_by", "rules"),
            )
        except ValueError:
            pass
    dna = eng = None
    by = "rules"
    lines = [x for x in re.split(r"(?<=[.!?…])\s+|\n+", r.transcript) if x.strip()]
    if llm is not None and r.transcript.strip():
        try:
            dna = extract_dna(llm, r.transcript, r.title)
            eng = judge_engage(llm, lines)
            by = llm.provider
        except Exception as e:  # noqa: BLE001
            log.warning("AI lỗi khi rút ADN cuốn hút: %s", e)
            dna = eng = None
    dna = dna or rules_dna(r.transcript, r.duration_s)
    eng = eng or rules_engage(lines)
    a["dna"] = {**dna.model_dump(), "_by": by}
    a["dna_score"] = eng.model_dump()
    r.analysis_json = json.dumps(a, ensure_ascii=False)
    session.add(r)
    session.commit()
    return dna, eng, by


def ref_core(session: Session, r: Reference, a: dict, llm) -> Core:
    """Lõi nội dung của mẫu (AI rút một lần rồi lưu lại; không có AI thì rút bằng luật)."""
    cached = a.get("core")
    if isinstance(cached, dict) and (cached.get("_by") != "rules" or llm is None):
        try:
            return Core(**{k: v for k, v in cached.items() if k != "_by"})
        except ValueError:
            pass
    core, by = None, "rules"
    if llm is not None and r.transcript.strip():
        try:
            core, by = extract_core(llm, r.transcript, {**a, "title": r.title}), llm.provider
        except Exception as e:  # noqa: BLE001
            log.warning("AI lỗi khi rút ý chính mẫu: %s", e)
    if core is None:
        core = rules_core(r.transcript, a, r.title)
    a["core"] = {**core.model_dump(), "_by": by}
    r.analysis_json = json.dumps(a, ensure_ascii=False)
    session.add(r)
    session.commit()
    return core


@router.get("/{ref_id}/estimate")
def estimate_ref(
    ref_id: int,
    count: int = 1,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    """Trước khi bấm: tối đa bao nhiêu lần gọi AI, tốn tối đa bao nhiêu (ước tính), x số video."""
    e = apply_estimate(session, c, user, owned_ref(session, user, ref_id))
    n = max(1, min(count, 20))
    return {**e, "calls_max": e["calls_max"] * n, "vnd_max": e["vnd_max"] * n, "count": n}


@router.post("/{ref_id}/apply")
def apply_ref(
    ref_id: int,
    body: ApplyIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    """Viết nội dung MỚI theo giọng kênh: dùng cấu trúc / kỹ thuật của mẫu, không chép lời gốc.
    Chế độ tự động (không xưng đã dùng, không bịa thông tin), có dòng công khai nếu là sản phẩm."""
    return write_from_ref(session, c, user, owned_ref(session, user, ref_id), body)


CALLS_PER_TRY = 3  # viết + chấm giữ ý chính + chấm độ cuốn hút


def apply_estimate(session: Session, c: AppContext, user: User, r: Reference, rewrites: int = 1):
    """Số lần gọi AI tối đa và chi phí tối đa (ước tính) cho một lần Viết từ mẫu."""
    from reelaff.ledger import cost_vnd

    llm = ai_client(session, c, user)
    if llm is None:
        return {"has_key": False, "calls_max": 0, "vnd_max": 0.0}
    a = json.loads(r.analysis_json or "{}")
    first = sum(
        1
        for k in ("core", "dna")
        if not (isinstance(a.get(k), dict) and a[k].get("_by") != "rules")
    )
    calls = first + CALLS_PER_TRY * (1 + rewrites)
    per = cost_vnd(llm.provider, 3000, 900, getattr(llm, "model", ""))  # một lần gọi lớn nhất
    return {"has_key": True, "calls_max": calls, "vnd_max": round(calls * per)}


def write_from_ref(
    session: Session, c: AppContext, user: User, r: Reference, body: ApplyIn
) -> dict:
    """Dùng chung cho nút Viết ở Video mẫu và cho Tự động / Hàng loạt từ video mẫu: cùng kiểm
    tra giữ ý chính, không chép lời gốc, độ cuốn hút."""
    a = json.loads(r.analysis_json or "{}")
    product = owned_product(session, user, body.product_id) if body.product_id else None
    llm = ai_client(session, c, user)
    core = ref_core(session, r, a, llm)
    dna, src_eng, _ = ref_dna(session, r, a, llm)
    src_score = score(src_eng)
    struct_notes, angle = structure_brief(a, body.mode)
    if body.mode == "remix":
        # Xoay mới = CÙNG câu chuyện, lời mới: chủ đề cụ thể từ lõi, không phải chủ đề chung chung
        topic = body.topic.strip() or core.topic or a.get("topic") or r.title
        notes = (
            mode_notes(core, dna, body.style, r.transcript)
            + "\n\n"
            + remix_notes(core, "remix")
            + "\n\n"
            + struct_notes
        )
        angle = f"Kể lại đúng câu chuyện “{core.topic}”, mở bằng điểm tò mò: {core.hook}"
        target = core
    else:
        topic = body.topic.strip() or (a.get("topic") or r.title)
        subject = product.name if product else topic
        notes = (
            struct_notes
            + "\n\n"
            + remix_notes(core, "structure", subject)
            + "\n\n"
            + RULES.format(mech=dna.hook_mechanism, bland=", ".join(BLAND[:10]))
        )
        target = Core(topic=subject, hook=core.hook)
    regen = sorted({i for i in body.regen if 0 <= i < len(body.prev)}) if body.prev else []
    if regen:
        notes += "\n\n" + regen_notes(body.prev, regen)
    length = length_for(r.duration_s)
    persona = _persona(session, user)
    orig = Originality()
    ai_error = ""
    content = None
    fid: Fidelity | None = None
    judged = None
    retried = False
    eng: Engage | None = None
    eng_retried = False
    eng_by = "rules"
    if llm is not None:
        feedback = ""
        for _attempt in range(1 + body.max_rewrites):
            try:
                content = ai_main(
                    llm, persona, product, topic, notes + feedback, length, "auto", angle
                )
            except Exception as e:  # noqa: BLE001
                ai_error = f"AI lỗi: {_err(e)} — đang dùng mẫu dự phòng."
                content = None
                break
            run, phrase = longest_common_run(
                "\n".join(content.narration) + "\n" + content.caption, r.transcript
            )
            orig.max_run, orig.phrase = run, phrase
            if run >= MAX_RUN and orig.rewrites < 1:
                orig.rewrites += 1
                feedback = (
                    f"\nLần trước bị trùng lời gốc ở đoạn “{orig.phrase}”. "
                    "Viết lại hoàn toàn bằng lời khác (vẫn giữ đúng ý chính)."
                )
                continue
            source = r.transcript if body.mode == "remix" else ""
            fid, judged = check(llm, target, source, content.narration, content.caption)
            if not fid.ok and not retried:
                retried = True
                feedback = (
                    f"\nBản trước LẠC Ý CHÍNH (điểm {fid.score:g}/10): {fid.reason} "
                    + (f"Bị thiếu: {'; '.join(fid.missing)}. " if fid.missing else "")
                    + (
                        f"Không có trong nguồn, phải bỏ: {'; '.join(fid.unverified)}. "
                        if fid.unverified
                        else ""
                    )
                    + f"Viết lại, giữ đúng chủ đề “{target.topic}”."
                )
                continue
            # Độ cuốn hút: không được nhạt hơn bản gốc quá 1 điểm, không câu sáo rỗng
            lines = (
                merge_locked(body.prev, content.narration, regen, _fixed(persona, content))
                if regen
                else content.narration
            )
            bland = bland_hits(lines)
            try:
                eng, eng_by = judge_engage(llm, lines), llm.provider
            except Exception:  # noqa: BLE001
                eng = None
            weak = eng is not None and score(eng) < src_score - MARGIN
            if (weak or bland) and not eng_retried:
                eng_retried = True
                feedback = (
                    "\nBản trước CHƯA CUỐN HÚT"
                    + (f" ({score(eng):g}/10, bản gốc {src_score:g}/10)" if eng else "")
                    + (f": {eng.note}" if eng and eng.note else "")
                    + (f". Bỏ câu sáo rỗng: {', '.join(bland)}" if bland else "")
                    + f". Mở bằng cú móc kiểu {dna.hook_mechanism} trong 3 giây, câu ngắn, cụ thể, "
                    "giữ mọi câu hỏi treo và kết bằng cú twist."
                )
                continue
            break
    if content is None:
        # Mẫu dự phòng chỉ dựng khung chung từ chủ đề / sản phẩm: ghi chú cấu trúc là chỉ dẫn
        # cho AI, không được đọc thành lời.
        if body.mode == "remix":  # cùng câu chuyện: giữ dáng kể chuyện, không thành list mẹo
            content = rules_retell(persona, core.topic or topic, core.facts, core.entities, length)
        else:
            content = rules_main(persona, product, topic, "", length, "auto", "")
            content.note = (
                "Mẫu dự phòng – khung chung, chưa áp dụng đúng cấu trúc mẫu. "
                "Thêm khoá Gemini để AI viết theo cấu trúc"
            )
    if regen:  # câu đã khoá giữ y nguyên
        content.narration = merge_locked(
            body.prev, content.narration, regen, _fixed(persona, content)
        )
    # Lần cuối: bỏ câu nào vẫn trùng >= 8 từ với lời gốc
    content.narration, orig.dropped = drop_copied(content.narration, r.transcript)
    run, phrase = longest_common_run("\n".join(content.narration), r.transcript)
    orig.max_run, orig.phrase = run, phrase
    if fid is None:  # không có AI / AI lỗi: kiểm tra bằng luật
        source = r.transcript if body.mode == "remix" else ""
        fid, judged = check(None, target, source, content.narration, content.caption)
    fid.retried = retried
    # Caption phải nói về nội dung video, không chỉ "theo dõi kênh"
    if (judged is not None and not judged.caption_on_topic) or not caption_mentions(
        content.caption, target
    ):
        content.caption = content_caption(
            target if target.teaser else target.model_copy(update={"teaser": content.hook}),
            content.cta,
            content.hashtags,
        )
    # Quy chế kịch bản: kiểm bằng code; chỗ sửa được bằng code (lời chào trước câu mở đầu) thì sửa,
    # không gọi thêm AI (vòng viết lại ở trên đã dùng hết lượt)
    from reelaff.ideas.main_content import enforce

    content = enforce(
        content,
        None,
        persona,
        product,
        topic,
        "\n".join(core.facts) + "\n" + r.transcript,
        fix=not regen,  # có câu đã khoá: chỉ kiểm, không đổi câu nào
    )
    bland = bland_hits(content.narration)
    if eng is None:
        eng, eng_by = rules_engage(content.narration), "rules"
    out = content.out()
    return {
        **out,
        "style": body.style,
        "engagement": {
            **eng.model_dump(),
            "score": score(eng),
            "source": src_score,
            "ok": score(eng) >= src_score - MARGIN and not bland,
            "bland": bland,
            "retried": eng_retried,
            "checked_by": eng_by,
        },
        "dna": dna.model_dump(),
        "regen": regen,
        "ai_error": ai_error,
        "has_key": llm is not None,
        "mode": body.mode,
        "topic": topic,
        "product_id": product.id if product else None,
        "originality": orig.out(),
        "fidelity": fid.model_dump(),
        "core": core.model_dump(),
        "reference": {
            "id": r.id,
            "title": r.title,
            "attribution": r.attribution,
            "source_url": r.source_url,
        },
    }


def cleanup_tmp(data_dir: str) -> None:
    """Xoá file tạm còn sót (vd. server tắt giữa chừng)."""
    folder = Path(data_dir) / "media" / "references"
    if folder.exists():
        shutil.rmtree(folder, ignore_errors=True)


class FootageIn(BaseModel):
    narration: list[str] = Field(min_length=1, max_length=14)
    title: str = Field(default="", max_length=120)
    caption: str = Field(default="", max_length=1000)
    speed: float = Field(default=1.0, ge=0.5, le=2.0)


WPS_VI = 3.2  # từ / giây khi đọc


@router.post("/{ref_id}/footage-video", status_code=status.HTTP_201_CREATED)
def footage_video(
    ref_id: int,
    body: FootageIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    """Video mới từ cảnh quay CỦA CHÍNH BẠN: lời mới + giọng mới + phụ đề, cảnh quay cắt khung
    9:16, zoom / lia chậm. Chỉ cho video bạn tải lên và xác nhận có quyền dùng."""
    from reelaff.api.storyboard import CreateVideoIn, build_video, storyboard_out
    from reelaff.storyboard.split import strip_links

    r = owned_ref(session, user, ref_id)
    asset = session.get(StockAsset, r.footage_asset_id) if r.footage_asset_id else None
    if not r.own_footage or asset is None or asset.user_id != user.id:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Chỉ dùng lại được cảnh quay của video bạn tự tải lên và xác nhận có quyền sử dụng. "
            "Video YouTube / của người khác chỉ dùng để học nội dung (bản quyền: lật, cắt khung "
            "không làm thay đổi điều đó).",
        )
    lines = [strip_links(x).strip() for x in body.narration if x.strip()]
    video, product = build_video(
        session,
        c,
        user,
        CreateVideoIn(
            script="\n".join(lines),
            title=(body.title or r.title or "Video từ cảnh quay của bạn")[:120],
            caption=body.caption,
            topic=(r.title or "")[:120],
        ),
    )
    clip = float(asset.duration or r.duration_s or 0)
    scenes = session.exec(
        select(Scene).where(Scene.video_id == video.id).order_by(Scene.position)
    ).all()
    at = 0.0
    for sc in scenes:
        sc.background_id = asset.id
        sc.acting_json = None
        sc.footage_offset = round(at % clip, 2) if clip > 1 else 0.0
        at += max(1.5, len(sc.narration.split()) / WPS_VI) * body.speed
        session.add(sc)
    session.commit()
    return storyboard_out(session, video, product)
