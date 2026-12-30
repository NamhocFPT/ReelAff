"""Tự động tạo video (một bấm): ý tưởng -> chọn ý hay nhất -> kịch bản -> chia cảnh -> gán mẫu
cảnh / nhân vật -> giọng đọc -> phụ đề -> dựng -> DỪNG ở "Chờ duyệt".

- Không bao giờ tự đăng: video cuối ở trạng thái `pending_review`, người dùng duyệt trong Hàng đợi.
- Chế độ tự động chỉ dùng dữ kiện sản phẩm: chỗ "[ĐIỀN TRẢI NGHIỆM THẬT: …]" thành câu hỏi
  trung tính cho người xem (không xưng đã dùng), "[KIỂM TRA THÔNG TIN: …]" bị bỏ, câu nhận đã
  dùng thử bị bỏ — để không có lời nào bịa trải nghiệm.
- Video sản phẩm bắt buộc có ảnh THẬT của sản phẩm (Shopee hoặc tự tải lên). Không có ảnh -> chặn.
- Trạng thái từng giai đoạn lưu trong DB: khởi động lại backend vẫn chạy tiếp được.
"""

import json
import logging
import re

from pydantic import BaseModel, Field
from sqlmodel import Session, select

from reelaff.ai.llm import AIError, AIRateLimitedError
from reelaff.freeform import CHECK_LABEL
from reelaff.ideas.content import SLOT, SLOT_LABEL
from reelaff.ideas.templates import IdeaDraft
from reelaff.models import (
    AutoRun,
    Idea,
    Product,
    Scene,
    SceneStatus,
    User,
    Video,
    VideoStatus,
    utcnow,
)

log = logging.getLogger("reelaff.auto")

AUTO_JOB = "auto"
STAGES: list[tuple[str, str, str]] = [
    # (khoá, nhãn, ai làm)
    ("ideas", "Lên ý tưởng", "ai"),
    ("pick", "Chọn ý tưởng hay nhất", "ai"),
    ("script", "Viết kịch bản", "ai"),
    ("split", "Chia cảnh", "ai"),
    ("assign", "Gán mẫu cảnh & nhân vật", "auto"),
    ("voice", "Giọng đọc", "auto"),
    ("subtitles", "Phụ đề", "auto"),
    ("render", "Dựng video", "auto"),
    ("review", "Chờ bạn duyệt", "you"),
]
STAGE_KEYS = [k for k, _, _ in STAGES]
AI_STAGES = ("ideas", "pick", "script", "split", "assign")
ACTIVE = ("queued", "running", "waiting")
NO_PHOTO = (
    "Sản phẩm chưa có ảnh thật. Video sản phẩm phải dùng ảnh thật (lấy từ Shopee hoặc tự tải lên "
    "ở trang Sản phẩm) — hệ thống không tự vẽ ảnh sản phẩm."
)
MAX_SCENE_RETRIES = 1


class AutoError(RuntimeError):
    pass


# ---------- Ảnh thật ----------


def product_photos(product: Product) -> list[str]:
    try:
        uploaded = [str(x) for x in json.loads(product.images_json or "[]") if str(x).strip()]
    except ValueError:
        uploaded = []
    main = [product.image_url] if (product.image_url or "").strip() else []
    return main + [u for u in uploaded if u not in main]


def has_real_photo(product: Product) -> bool:
    return bool(product_photos(product))


# ---------- Kịch bản chế độ tự động ----------

FIRST_PERSON = re.compile(
    r"\b(mình|tôi|tui|em|vẹt)\s+(đã\s+)?(dùng|xài|thử|mua)\s*(thử|rồi|qua)?\b"
    r"|\bdùng thử rồi\b|\bxài rồi\b|\bđã test\b",
    re.IGNORECASE,
)


def _slot_text(slot: str) -> tuple[str, str]:
    inner = slot.strip("[]")
    label, _, rest = inner.partition(":")
    return label.strip().upper(), rest.strip()


def auto_line(line: str) -> str | None:
    """Một dòng kịch bản -> dòng an toàn cho chế độ tự động (None = bỏ dòng)."""
    slots = SLOT.findall(line)
    if not slots:
        return None if FIRST_PERSON.search(line) else line.strip() or None
    rest = SLOT.sub("", line).strip(" ,;:-–")
    for slot in slots:
        label, question = _slot_text(slot)
        if label == CHECK_LABEL:
            return None  # khẳng định cần kiểm chứng: không tự nói khi chưa có nguồn
        if label == SLOT_LABEL and question:
            # câu hỏi cho người xem, không xưng là đã dùng
            return f"Bạn nào dùng rồi kể giúp nha: {question.rstrip('.?! ')}?"
    return None if not rest or FIRST_PERSON.search(rest) else rest


def auto_script(lines: list[str]) -> list[str]:
    out: list[str] = []
    asked = False
    for raw in lines:
        line = auto_line(str(raw))
        if not line:
            continue
        if line.startswith("Bạn nào dùng rồi"):
            if asked:  # một câu hỏi người xem là đủ
                continue
            asked = True
        out.append(line)
    return out


# ---------- AI chọn ý tưởng ----------


class RankOut(BaseModel):
    best: int = Field(description="Số thứ tự (bắt đầu từ 1) của ý tưởng tốt nhất")
    reason: str = Field(description="Lý do ngắn, 1 câu")


def rank_ideas(llm, ideas: list[IdeaDraft], subject: str) -> tuple[int, str]:
    listing = "\n".join(
        f"{i + 1}. [{d.pillar}] Hook: {d.hook} — Góc: {d.angle} — Vì sao: {d.why}"
        for i, d in enumerate(ideas)
    )
    out = llm.parse(
        "Bạn là trưởng nhóm nội dung Reels. Chọn ý tưởng có hook mạnh nhất, dễ làm video "
        "15–30 giây nhất, và KHÔNG cần trải nghiệm thật hay số liệu ngoài dữ liệu có sẵn.",
        f"Đối tượng: {subject}\nCác ý tưởng:\n{listing}\nTrả về số thứ tự ý tưởng tốt nhất.",
        RankOut,
        "low",
    )
    best = out.best - 1 if 1 <= out.best <= len(ideas) else 0
    return best, out.reason.strip()[:200]


# ---------- Trạng thái ----------


def stages_of(run: AutoRun) -> dict:
    try:
        data = json.loads(run.stages_json or "{}")
    except ValueError:
        data = {}
    return data if isinstance(data, dict) else {}


def state_of(run: AutoRun) -> dict:
    try:
        data = json.loads(run.state_json or "{}")
    except ValueError:
        data = {}
    return data if isinstance(data, dict) else {}


def set_state(run: AutoRun, **kv) -> None:
    st = state_of(run)
    st.update(kv)
    run.state_json = json.dumps(st, ensure_ascii=False)


def mark(run: AutoRun, stage: str, status: str, detail: str = "") -> None:
    data = stages_of(run)
    data[stage] = {"status": status, "detail": detail[:300], "at": utcnow().isoformat()}
    run.stages_json = json.dumps(data, ensure_ascii=False)
    if status == "running":
        run.stage = stage
    run.updated_at = utcnow()


def run_out(session: Session, run: AutoRun) -> dict:
    data = stages_of(run)
    product = session.get(Product, run.product_id) if run.product_id else None
    video = session.get(Video, run.video_id) if run.video_id else None
    done = sum(1 for k in STAGE_KEYS if data.get(k, {}).get("status") == "done")
    st = state_of(run)
    return {
        "id": run.id,
        "status": run.status,
        "stage": run.stage,
        "error": run.error,
        "source": run.source,
        "product_id": run.product_id,
        "product_name": product.name if product else None,
        "topic": run.topic,
        "series_id": run.series_id,
        "host_id": run.host_id,
        "guest_id": run.guest_id,
        "video_id": run.video_id,
        "video_status": video.status.value if video else None,
        "title": (video.title if video else None) or st.get("hook") or run.topic,
        "script": st.get("script") or "",
        "main_points": st.get("main_points") or [],
        "idea": st.get("idea"),
        "pick_reason": st.get("pick_reason"),
        "reference_id": run.reference_id,
        "rewrite": run.rewrite,
        "idea_id": run.idea_id,
        "voice": run.voice,
        "next_part": run.next_part,
        "rules": st.get("rules"),
        "rules_override": bool(st.get("rules_override")),
        "next_idea": st.get("next_part"),
        "batch_id": run.batch_id,
        "stock_mode": run.stock_mode,
        "length": run.length,
        "progress": round(done / len(STAGE_KEYS) * 100),
        "stages": [
            {
                "key": k,
                "label": label,
                "who": who,
                "status": data.get(k, {}).get("status", "pending"),
                "detail": data.get(k, {}).get("detail", ""),
            }
            for k, label, who in STAGES
        ],
        "created_at": run.created_at.isoformat(),
        "updated_at": run.updated_at.isoformat(),
    }


def _save(session: Session, run: AutoRun) -> None:
    run.updated_at = utcnow()
    session.add(run)
    session.commit()
    session.refresh(run)


# ---------- Chạy các giai đoạn AI (job "auto" trong worker) ----------


def _ai_or_rules(run: AutoRun, stage: str, fn_ai, fn_rules):
    """Thử AI; chạm giới hạn miễn phí / lỗi AI -> dùng mẫu có sẵn và ghi lý do."""
    if fn_ai is not None:
        try:
            return fn_ai(), None
        except AIRateLimitedError as e:
            return fn_rules(), f"{e} Dùng mẫu có sẵn cho bước này."
        except AIError as e:
            return fn_rules(), f"AI lỗi: {str(e)[:150]}. Dùng mẫu có sẵn."
        except Exception as e:  # noqa: BLE001
            log.warning("Tự động: AI lỗi ở %s: %s", stage, e)
            return fn_rules(), "Không gọi được AI. Dùng mẫu có sẵn."
    return fn_rules(), None


def run_ai_stages(session: Session, run: AutoRun, c) -> None:
    """Các bước cần AI. Bước đã xong (state đã lưu) được bỏ qua khi chạy tiếp."""
    from reelaff.api.brand import get_kit
    from reelaff.api.deps import ai_client
    from reelaff.api.storyboard import CreateVideoIn, build_video, ensure_editable
    from reelaff.characters import (
        default_host,
        owned_character,
        owned_series,
        persona_with,
        series_guest_id,
    )
    from reelaff.freeform import FREE_PILLARS
    from reelaff.ideas.ideator import ClaudeIdeator
    from reelaff.ideas.persona import persona_of
    from reelaff.ideas.templates import fallback_ideas
    from reelaff.ideas.topics import (
        claude_topic_ideas,
        fallback_topic_ideas,
    )
    from reelaff.storyboard.pipeline import queue_scene

    user = session.get(User, run.user_id)
    product = session.get(Product, run.product_id) if run.product_id else None
    if run.product_id and (product is None or product.user_id != run.user_id):
        raise AutoError("Không tìm thấy sản phẩm")
    if product is not None and not has_real_photo(product):
        raise AutoError(NO_PHOTO)
    series = owned_series(session, user, run.series_id)
    host = owned_character(session, user, run.host_id or (series.host_id if series else None))
    pick = None
    if run.preset == "auto":  # chọn theo chủ đề trước khi viết để giọng văn khớp người dẫn
        from reelaff.api.storyboard import recent_looks
        from reelaff.storyboard.style_pick import pick_style

        subject = product.name if product else run.topic
        pick = pick_style(subject, product is not None, recent_looks(session, user))
    want_stick = run.preset == "stickman_story" or (
        pick is not None
        and pick.stickman
        and product is None
        and not run.host_id
        and not (series and series.host_id)
    )
    if want_stick and (host is None or host.species != "stickman"):
        from reelaff.characters import stickman_host

        host = stickman_host(session, user)
    host = host or default_host(session, user)
    guest = owned_character(session, user, run.guest_id or series_guest_id(series))
    friend = guest.name if guest else ""
    kit = get_kit(session, user)
    persona = persona_with(persona_of(kit), host)
    if series and (series.intro or series.outro):
        from dataclasses import replace

        persona = replace(
            persona,
            opening=series.intro or persona.opening,
            closing=series.outro or persona.closing,
        )
    llm = ai_client(session, c, user)
    ideator = ClaudeIdeator(llm) if llm is not None else None
    run.source = llm.provider if llm is not None else "rules"
    st = state_of(run)
    pillar = run.pillar or (series.pillar if series else "")

    ref = None
    if run.reference_id:
        from reelaff.models import Reference

        ref = session.get(Reference, run.reference_id)
        if ref is None or ref.user_id != run.user_id:
            raise AutoError("Không tìm thấy video mẫu")
    # 1–2. Từ video mẫu: ý tưởng chính là câu chuyện / cấu trúc của mẫu (không cần lên ý tưởng)
    if ref is not None and "ideas" not in st:
        from reelaff.references.engage import STYLE_LABEL

        how = (
            f"Xoay mới ({STYLE_LABEL.get(run.rewrite, 'Bám sát')})"
            if product is None
            else "Áp cấu trúc"
        )
        idea0 = IdeaDraft(pillar=pillar, hook=ref.title[:120], angle=how, why="Từ video mẫu")
        set_state(
            run, ideas=[idea0.__dict__], idea=idea0.__dict__, hook=idea0.hook, pick_reason=how
        )
        mark(run, "ideas", "done", f"Từ video mẫu “{ref.title[:60]}”")
        mark(run, "pick", "done", how)
        _save(session, run)
        st = state_of(run)
    # 1–2. Từ ý tưởng đã lưu: giữ móc mở đầu, hướng, kịch bản của ý tưởng (không lên ý tưởng mới)
    saved_idea = None
    if run.idea_id:
        saved_idea = session.get(Idea, run.idea_id)
        if saved_idea is None or saved_idea.user_id != run.user_id:
            raise AutoError("Không tìm thấy ý tưởng")
    if saved_idea is not None and "ideas" not in st:
        from reelaff.ideas.content import remove_slots

        try:
            raw_lines = [str(x) for x in json.loads(saved_idea.script_json or "[]")]
        except ValueError:
            raw_lines = []
        # chế độ tự động: bỏ các chỗ "điền trải nghiệm thật" (không bịa trải nghiệm)
        script_lines = [t for t in (remove_slots(x).strip() for x in raw_lines) if t]
        try:
            templates = list(json.loads(saved_idea.templates_json or "[]"))
        except ValueError:
            templates = []
        idea0 = IdeaDraft(
            pillar=saved_idea.pillar or pillar,
            hook=saved_idea.hook,
            angle=saved_idea.angle,
            why=saved_idea.why or "Ý tưởng đã lưu",
            templates=templates,
        )
        set_state(
            run,
            ideas=[idea0.__dict__],
            idea=idea0.__dict__,
            hook=idea0.hook,
            pick_reason="Ý tưởng bạn chọn",
            idea_script=script_lines,
            idea_caption=saved_idea.caption,
        )
        mark(run, "ideas", "done", f"Từ ý tưởng “{saved_idea.hook[:60]}”")
        mark(run, "pick", "done", "Ý tưởng bạn chọn")
        _save(session, run)
        st = state_of(run)
    # 1. Ý tưởng
    if "ideas" not in st:
        mark(run, "ideas", "running")
        _save(session, run)
        if product is not None:
            pillars = [pillar] if pillar else list(persona.pillars)[:3]
            ideas, note = _ai_or_rules(
                run,
                "ideas",
                (lambda: ideator.ideas(product, persona, pillars)) if ideator else None,
                lambda: fallback_ideas(product, persona, pillars),
            )
        else:
            pillars = [pillar] if pillar else list(FREE_PILLARS)[:3]
            ideas, note = _ai_or_rules(
                run,
                "ideas",
                (lambda: claude_topic_ideas(ideator, run.topic, persona, pillars, friend))
                if ideator
                else None,
                lambda: fallback_topic_ideas(run.topic, pillars),
            )
        set_state(run, ideas=[d.__dict__ for d in ideas], ideas_note=note)
        mark(run, "ideas", "done", note or f"{len(ideas)} ý tưởng")
        _save(session, run)
        st = state_of(run)
    ideas = [IdeaDraft(**d) for d in st["ideas"]]

    # 2. Chọn ý hay nhất
    if "idea" not in st:
        mark(run, "pick", "running")
        _save(session, run)
        subject = product.name if product else (run.topic or "nội dung tự do")
        if llm is not None and len(ideas) > 1:
            (best, reason), note = _ai_or_rules(
                run,
                "pick",
                lambda: rank_ideas(llm, ideas, subject),
                lambda: (0, "Chọn ý tưởng đầu tiên"),
            )
        else:
            (best, reason), note = (0, "Chọn ý tưởng đầu tiên (mẫu có sẵn)"), None
        chosen = ideas[best]
        set_state(run, idea=chosen.__dict__, hook=chosen.hook, pick_reason=reason)
        mark(run, "pick", "done", note or f"“{chosen.hook}” — {reason}")
        _save(session, run)
        st = state_of(run)
    idea = IdeaDraft(**st["idea"])

    # 3. Kịch bản (chế độ tự động: không trải nghiệm bịa, không khẳng định chưa kiểm chứng)
    if "script" not in st:
        mark(run, "script", "running")
        _save(session, run)
        from reelaff.ideas.main_content import ai_main, rules_main

        length = run.length if run.length in ("short", "medium", "long") else "medium"
        idea_text = f"{idea.hook} — {idea.angle}".strip(" —")
        # Nội dung chính đầy đủ (mở đầu, ý chính có chi tiết, ví dụ, mẹo, kêu gọi) ở chế độ
        # tự động: không xưng đã dùng, bỏ khẳng định chưa kiểm chứng, chỉ dùng dữ liệu thật.
        if len(st.get("idea_script") or []) >= 2:  # ý tưởng đã có kịch bản: dùng đúng kịch bản đó
            from reelaff.ideas.main_content import MainContent

            lines0 = list(st["idea_script"])
            content = MainContent(
                hook=lines0[0],
                points=[],
                example="",
                tip="",
                cta="",
                narration=lines0,
                caption=st.get("idea_caption") or "",
            )
            note = "Giữ kịch bản của ý tưởng"
        elif ref is not None:  # cùng bộ kiểm tra với nút Viết ở Video mẫu (giữ ý, không chép lời)
            from reelaff.api.references import ApplyIn, write_from_ref
            from reelaff.ideas.main_content import content_from

            out = write_from_ref(
                session,
                c,
                user,
                ref,
                ApplyIn(
                    mode="remix" if product is None else "structure",
                    product_id=product.id if product else None,
                    topic="" if product else run.topic,
                    style=run.rewrite
                    if run.rewrite in ("close", "balanced", "creative")
                    else "close",
                ),
            )
            content = content_from(out)
            fid = out.get("fidelity") or {}
            note = (out.get("ai_error") or out.get("note") or "") + (
                f" · giữ ý {fid.get('score', 0):g}/10" if fid else ""
            )
            note = note.strip(" ·")
        else:
            content, note = _ai_or_rules(
                run,
                "script",
                (
                    lambda: ai_main(
                        llm,
                        persona,
                        product,
                        run.topic,
                        st.get("ref_notes", ""),
                        length,
                        "auto",
                        idea_text,
                        next_part=run.next_part,  # type: ignore[arg-type]
                    )
                )
                if llm is not None
                else None,
                lambda: rules_main(persona, product, run.topic, "", length, "auto", idea_text),
            )
        lines = [x for x in content.narration if x]
        if len(lines) < 2:
            raise AutoError("Kịch bản tự động quá ngắn sau khi bỏ các chỗ cần trải nghiệm thật")
        lines, score_note = _check_hook(session, run, llm, lines, idea.hook)
        if score_note:
            note = f"{note} · {score_note}".strip(" ·") if note else score_note
        # Quy chế kịch bản: kiểm; chưa đạt thì tự viết lại MỘT lần các cảnh chưa đạt
        from reelaff.ideas.main_content import enforce
        from reelaff.ideas.script_rules import recent_hook_types

        content.narration = lines
        ref_src = ref.transcript if ref is not None and product is None else ""
        content = enforce(
            content,
            llm,
            persona,
            product,
            run.topic,
            # video mẫu (không sản phẩm): kiểm "đúng chủ đề" so với chính lời của mẫu
            f"{st.get('ref_notes', '')}\n{ref_src}",
            next_part=run.next_part,  # type: ignore[arg-type]
            recent_hook_types=recent_hook_types(session, run.user_id),
        )
        lines = [x for x in content.narration if x]
        rules = content.rules or {}
        if content.rules_rewritten:
            note = f"{note} · đã sửa theo quy chế".strip(" ·")
        caption = content.caption
        if content.hashtags:
            caption = f"{caption}\n{' '.join(content.hashtags)}"
        set_state(
            run,
            script="\n".join(lines),
            caption=caption.strip()[:1000],
            main_points=[{"title": p.title, "detail": p.detail} for p in content.points],
            kind=content.kind,  # loại nội dung AI ghi kèm (không tốn thêm lượt)
            rules=rules,
            hook_type=rules.get("hook_type", ""),
            next_part=content.next_part,
        )
        mark(run, "script", "done", note or f"{len(lines)} câu")
        _save(session, run)
        st = state_of(run)

    # Cổng quy chế: chưa đạt (sau 1 lần tự sửa) thì dừng ở "Cần sửa" — không chia cảnh, không dựng.
    # Bạn sửa lời rồi chạy tiếp, hoặc bấm "Vẫn dùng".
    rules = st.get("rules") or {}
    if not run.video_id and rules and not rules.get("ok", True) and not st.get("rules_override"):
        msg = "Chưa đạt quy chế: " + "; ".join(
            f"{p['part_label']}"
            + (f" (cảnh {p['index'] + 1})" if p.get("index") is not None else "")
            + f": {p['reason']}"
            for p in rules.get("problems", [])
        )
        mark(run, "script", "needs_fix", msg[:500])
        run.status, run.error = "needs_fix", msg[:500]
        _save(session, run)
        return

    # 4–5. Chia cảnh + gán mẫu cảnh / nhân vật (tạo video, duyệt cảnh, đưa vào hàng đợi)
    if not run.video_id:
        mark(run, "split", "running")
        _save(session, run)
        if saved_idea is None:
            saved_idea = Idea(
                product_id=product.id if product else None,
                user_id=run.user_id,
                topic=run.topic,
                pillar=idea.pillar,
                hook=idea.hook,
                angle=idea.angle,
                why=idea.why,
                templates_json=json.dumps(idea.templates),
                slots_json="[]",
                script_json="[]",
                source=run.source,
            )
        else:
            saved_idea.status = "used"
        session.add(saved_idea)
        session.commit()
        session.refresh(saved_idea)
        body = CreateVideoIn(
            product_id=product.id if product else None,
            topic=run.topic,
            setting=(series.setting if series else None) or "studio",
            script=st["script"],
            idea_id=saved_idea.id,
            caption=st.get("caption") or None,
            title=idea.hook[:120] or None,
            # Người dẫn bạn / chuỗi chọn thì giữ; còn lại để build_video chọn CÙNG LÚC với phong
            # cách theo kịch bản đã viết (tránh "Tự chọn: Người que" mà cảnh vẫn là Vẹt)
            host_id=host.id if (run.host_id or run.preset == "stickman_story") else None,
            guest_id=guest.id if guest else None,
            series_id=series.id if series else None,
            use_friend=bool(guest),
            preset=run.preset if run.preset in ("stickman_story", "auto") else "",
            content_kind=st.get("kind", ""),
            voice=run.voice or None,
            hook_type=st.get("hook_type", ""),
            rules=st.get("rules") or None,
            next_part=st.get("next_part") if run.next_part != "no" else None,
        )
        # chọn lại theo kịch bản đã viết (+ loại AI ghi kèm khi từ khoá không chắc);
        # người dẫn đã chọn ở trên được giữ (host_id)
        video, _ = build_video(session, c, user, body)
        run.video_id = video.id
        scenes = ensure_editable(session, video)
        mark(run, "split", "done", f"{len(scenes)} cảnh ({video.split_source})")
        mark(run, "assign", "running")
        _save(session, run)
        _assign_photos(session, video, product, scenes)
        bg_note = _auto_backgrounds(session, c, user, run, video, product, llm)
        for s in scenes:
            s.approved = True  # tự duyệt từng cảnh; video cuối vẫn phải chờ bạn duyệt
            session.add(s)
        session.commit()
        host_name = host.name + (f" + {guest.name}" if guest else "")
        mark(
            run, "assign", "done", f"Người dẫn: {host_name}" + (f" · {bg_note}" if bg_note else "")
        )
        _save(session, run)
    video = session.get(Video, run.video_id)
    scenes = list(session.exec(select(Scene).where(Scene.video_id == video.id)).all())
    for s in scenes:
        if s.status in (SceneStatus.DRAFT, SceneStatus.FAILED):
            queue_scene(session, s)
    run.status = "waiting"
    mark(run, "voice", "running")
    _save(session, run)


PLAIN_LOOKS = ("whiteboard", "mono")
PHOTO_TEMPLATES = ("san_pham", "diem_noi_bat", "so_sanh", "cta", "classic")


def _auto_backgrounds(session: Session, c, user, run: AutoRun, video: Video, product, llm) -> str:
    """Tự chọn cảnh nền (Pexels/Pixabay) cho các cảnh không lấy ảnh sản phẩm làm trọng tâm.
    Lỗi kho không làm hỏng lần chạy: chỉ ghi chú."""
    mode = run.stock_mode or "auto"
    if mode == "off":
        return ""
    if video.look in PLAIN_LOOKS:  # bảng trắng / tối giản: nền video kho làm vỡ phong cách
        return "Không gắn nền video kho (phong cách bảng trắng / tối giản) — vẫn chọn tay được"
    from reelaff.api.stock import refresh_credits
    from reelaff.stock.auto_pick import auto_backgrounds

    suggester = None
    if llm is not None and getattr(c, "keyword_suggester_factory", None):
        try:
            suggester = c.keyword_suggester_factory(llm)
        except Exception:  # noqa: BLE001 — không có AI thì dùng bảng từ
            suggester = None
    try:
        res = auto_backgrounds(
            session,
            c,
            user,
            video,
            mode,
            product_name=product.name if product else (run.topic or video.title or ""),
            suggester=suggester,
        )
    except Exception as e:  # noqa: BLE001
        return f"Không tự chọn được cảnh nền ({e})"
    if res.picked:
        refresh_credits(session, video)
    if res.provider is None and mode == "auto" and not res.picked:
        # chưa có khoá kho nào: im lặng, không làm phiền
        return "" if res.errors and res.errors[0].startswith("Chưa có khoá") else res.note()
    return res.note()


def _assign_photos(session: Session, video: Video, product: Product | None, scenes) -> None:
    """Video sản phẩm: các cảnh sản phẩm dùng lần lượt các ảnh thật (không ảnh AI)."""
    if product is None:
        return
    from reelaff.models import SceneAsset

    photos = product_photos(product)
    extra = photos[1:]  # ảnh tải lên thêm (ảnh chính đã là mặc định của mẫu cảnh)
    i = 0
    for s in scenes:
        if s.template.value in PHOTO_TEMPLATES:
            s.asset = SceneAsset.PRODUCT
            if extra and not (s.image or "").strip():
                s.image = extra[i % len(extra)] if i else None
                i += 1
            session.add(s)


# ---------- Theo dõi tạo cảnh / dựng (gọi định kỳ từ worker) ----------


def advance_runs(session: Session) -> int:
    """Cập nhật các lần chạy đang chờ worker: cảnh xong -> dựng; dựng xong -> chờ duyệt."""
    from reelaff.jobs.queue import JobQueue
    from reelaff.storyboard.pipeline import ASSEMBLE_JOB, queue_scene

    changed = 0
    for run in session.exec(select(AutoRun).where(AutoRun.status == "waiting")).all():
        video = session.get(Video, run.video_id) if run.video_id else None
        if video is None:
            run.status, run.error = "failed", "Video đã bị xoá"
            _save(session, run)
            changed += 1
            continue
        scenes = list(session.exec(select(Scene).where(Scene.video_id == video.id)).all())
        data = stages_of(run)
        before = run.stages_json
        if video.status == VideoStatus.PENDING_REVIEW or video.status in (
            VideoStatus.APPROVED,
            VideoStatus.SCHEDULED,
            VideoStatus.PUBLISHED,
        ):
            for k in ("voice", "subtitles", "render"):
                if data.get(k, {}).get("status") != "done":
                    mark(run, k, "done")
            mark(run, "review", "waiting", "Video đã dựng xong. Xem và duyệt trong Hàng đợi đăng.")
            run.status = "done"
            run.stage = "review"
        elif video.status == VideoStatus.FAILED:
            mark(run, "render", "failed", video.render_error or "Dựng video thất bại")
            run.status, run.error = "failed", video.render_error or "Dựng video thất bại"
        elif video.status == VideoStatus.RENDERING:
            for k in ("voice", "subtitles"):
                if data.get(k, {}).get("status") != "done":
                    mark(run, k, "done")
            if data.get("render", {}).get("status") != "running":
                mark(run, "render", "running", "Remotion đang dựng video")
        else:
            failed = [s for s in scenes if s.status == SceneStatus.FAILED]
            if failed:
                st = state_of(run)
                tries = int(st.get("scene_retries", 0))
                if tries < MAX_SCENE_RETRIES:
                    set_state(run, scene_retries=tries + 1)
                    for s in failed:
                        queue_scene(session, s)
                else:
                    msg = failed[0].error or "Tạo cảnh thất bại"
                    step = "subtitles" if "phụ đề" in msg.lower() else "voice"
                    mark(run, step, "failed", msg)
                    run.status, run.error = "failed", msg
            elif scenes and all(s.status == SceneStatus.DONE for s in scenes):
                mark(run, "voice", "done", f"{len(scenes)} cảnh")
                mark(run, "subtitles", "done")
                mark(run, "render", "running", "Remotion đang dựng video")
                video.status = VideoStatus.RENDERING
                video.render_error = None
                session.add(video)
                session.commit()
                JobQueue(session).enqueue(ASSEMBLE_JOB, {"video_id": video.id}, max_attempts=1)
            else:
                busy = [
                    s
                    for s in scenes
                    if s.status in (SceneStatus.GENERATING_SUBTITLES, SceneStatus.RENDERING)
                ]
                done = sum(1 for s in scenes if s.status == SceneStatus.DONE)
                mark(run, "voice", "running", f"{done}/{len(scenes)} cảnh xong")
                if busy and data.get("subtitles", {}).get("status") != "running":
                    mark(run, "subtitles", "running")
        if run.stages_json != before or run.status != "waiting":
            _save(session, run)
            changed += 1
    return changed


def process_auto_job(session: Session, payload: dict, c) -> None:
    run = session.get(AutoRun, payload.get("run_id"))
    if run is None or run.status not in ("queued", "running"):
        return
    run.status = "running"
    run.error = None
    _save(session, run)
    try:
        run_ai_stages(session, run, c)
    except Exception as e:  # noqa: BLE001 — lỗi nào cũng ghi vào lần chạy để bấm "Chạy tiếp"
        from fastapi import HTTPException

        session.rollback()
        run = session.get(AutoRun, run.id)
        if isinstance(e, HTTPException):
            msg = str(e.detail)[:300]
        else:
            msg = str(e) if isinstance(e, AutoError | AIError) else f"Lỗi: {str(e)[:200]}"
        if not isinstance(e, AutoError | AIError | HTTPException):
            log.exception("Tự động tạo video lỗi")
        mark(run, run.stage, "failed", msg)
        run.status, run.error = "failed", msg
        _save(session, run)


# ---------- Bắt đầu / huỷ / chạy tiếp ----------


def start_run(session: Session, run: AutoRun) -> AutoRun:
    from reelaff.jobs.queue import JobQueue

    run.status = "queued"
    run.stage = "ideas"
    session.add(run)
    session.commit()
    session.refresh(run)
    JobQueue(session).enqueue(AUTO_JOB, {"run_id": run.id}, max_attempts=1)
    return run


def cancel_run(session: Session, run: AutoRun) -> AutoRun:
    if run.status not in ACTIVE and run.status not in ("failed", "needs_fix"):
        raise AutoError("Lần chạy này đã kết thúc")
    if run.video_id:
        video = session.get(Video, run.video_id)
        if video is not None and video.status == VideoStatus.RENDERING:
            raise AutoError("Video đang được dựng, đợi dựng xong rồi huỷ")
        for s in session.exec(select(Scene).where(Scene.video_id == run.video_id)).all():
            if s.status == SceneStatus.QUEUED:
                s.status = SceneStatus.DRAFT  # job cũ sẽ bỏ qua cảnh không còn ở hàng đợi
                session.add(s)
    mark(run, run.stage, "cancelled", "Bạn đã huỷ")
    run.status = "cancelled"
    _save(session, run)
    return run


def resume_run(session: Session, run: AutoRun) -> AutoRun:
    """Chạy tiếp từ giai đoạn bị lỗi / bị huỷ; các bước đã xong giữ nguyên."""
    from reelaff.jobs.queue import JobQueue
    from reelaff.storyboard.pipeline import ASSEMBLE_JOB, queue_scene

    if run.status in ACTIVE or run.status == "done":
        raise AutoError("Lần chạy này không cần chạy tiếp")
    run.error = None
    set_state(run, scene_retries=0)
    video = session.get(Video, run.video_id) if run.video_id else None
    if video is None:
        return start_run(session, run)
    if video.status == VideoStatus.FAILED:
        video.status = VideoStatus.RENDERING
        video.render_error = None
        session.add(video)
        session.commit()
        JobQueue(session).enqueue(ASSEMBLE_JOB, {"video_id": video.id}, max_attempts=1)
    else:
        for s in session.exec(select(Scene).where(Scene.video_id == video.id)).all():
            if s.status in (SceneStatus.FAILED, SceneStatus.DRAFT):
                if not s.approved:
                    s.approved = True
                queue_scene(session, s)
    run.status = "waiting"
    mark(run, run.stage if run.stage not in AI_STAGES else "voice", "running", "Chạy tiếp")
    _save(session, run)
    return run


def accept_script(session: Session, run: AutoRun) -> AutoRun:
    """ "Vẫn dùng": dùng kịch bản dù chưa đạt quy chế (bạn tự chịu trách nhiệm), chạy tiếp."""
    if run.status != "needs_fix":
        raise AutoError("Kịch bản này không ở trạng thái Cần sửa")
    set_state(run, rules_override=True)
    mark(run, "script", "done", "Vẫn dùng (bạn chọn, kịch bản chưa đạt quy chế)")
    run.error = None
    return start_run(session, run)


def _ref_text(session: Session, run: AutoRun) -> str:
    """Lời của video mẫu mà lần chạy dùng (để kiểm "đúng chủ đề"); không có mẫu thì rỗng."""
    if not run.reference_id:
        return ""
    from reelaff.models import Reference

    ref = session.get(Reference, run.reference_id)
    return ref.transcript if ref is not None and ref.user_id == run.user_id else ""


def edit_script(session: Session, run: AutoRun, lines: list[str]) -> AutoRun:
    """Bạn sửa lời ở trạng thái Cần sửa: kiểm lại bằng code (không gọi AI); đạt thì chạy tiếp."""
    from reelaff.api.brand import get_kit
    from reelaff.ideas.ideator import product_facts
    from reelaff.ideas.persona import persona_of
    from reelaff.ideas.script_rules import check
    from reelaff.storyboard.acting import is_serious

    if run.status != "needs_fix":
        raise AutoError("Kịch bản này không ở trạng thái Cần sửa")
    lines = [x.strip() for x in lines if x and x.strip()]
    if len(lines) < 2:
        raise AutoError("Kịch bản cần ít nhất 2 câu")
    user = session.get(User, run.user_id)
    product = session.get(Product, run.product_id) if run.product_id else None
    persona = persona_of(get_kit(session, user))
    st = state_of(run)
    nxt = (st.get("next_part") or {}).get("outline", "") if run.next_part != "no" else ""
    v = check(
        lines,
        fmt="episode" if nxt else "standalone",
        next_outline=nxt,
        topic=run.topic or (product.name if product else ""),
        source=product_facts(product) if product else _ref_text(session, run),
        names=(persona.mascot_name,),
        greetings=(persona.opening,) if persona.opening else (),
        serious=is_serious(f"{run.topic} {' '.join(lines)}"),
    )
    set_state(run, script="\n".join(lines), rules=v.out(), hook_type=v.hook_type)
    if not v.ok:
        msg = "Chưa đạt quy chế: " + v.summary()
        mark(run, "script", "needs_fix", msg[:500])
        run.error = msg[:500]
        _save(session, run)
        return run
    mark(run, "script", "done", "Bạn đã sửa, đạt quy chế")
    run.error = None
    return start_run(session, run)


def recover_runs(session: Session) -> None:
    """Khởi động lại backend: lần chạy đang ở bước AI -> đưa lại vào hàng đợi (chạy tiếp)."""
    from reelaff.jobs.queue import JobQueue

    for run in session.exec(select(AutoRun).where(AutoRun.status == "running")).all():
        run.status = "queued"
        _save(session, run)
        JobQueue(session).enqueue(AUTO_JOB, {"run_id": run.id}, max_attempts=1)


def _check_hook(session: Session, run, llm, lines: list[str], title: str) -> tuple[list[str], str]:
    """Lái tự động bật "tự chấm kịch bản": AI chấm, câu mở dưới ngưỡng thì thay bằng câu mở tốt hơn.
    Lỗi AI không làm hỏng video (giữ nguyên kịch bản)."""
    from reelaff.models import AutopilotConfig

    cfg = session.exec(
        select(AutopilotConfig).where(AutopilotConfig.user_id == run.user_id)
    ).first()
    if llm is None or cfg is None or cfg.min_hook_score <= 0:
        return lines, ""
    from reelaff.research.ai import overall, score_script

    try:
        sc = score_script(llm, "\n".join(lines), title)
    except Exception as e:  # noqa: BLE001
        log.warning("Chấm kịch bản tự động lỗi: %s", e)
        return lines, ""
    set_state(run, script_score={"overall": overall(sc), "hook": sc.hook.score})
    if sc.hook.score < cfg.min_hook_score and sc.better_hook.strip():
        return [sc.better_hook.strip(), *lines[1:]], (
            f"câu mở {sc.hook.score}/10 < {cfg.min_hook_score}: đã viết lại"
        )
    return lines, f"điểm kịch bản {overall(sc)}/10"
