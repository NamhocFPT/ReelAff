"""Worker: video bấm "Lưu & dựng lại" -> khi mọi cảnh đã tạo xong thì dựng video cuối."""

from sqlmodel import Session, select

from reelaff.models import Scene, SceneStatus, Video, VideoStatus

BUSY = (SceneStatus.GENERATING_VOICE, SceneStatus.GENERATING_SUBTITLES, SceneStatus.RENDERING)


def advance_rebuilds(session: Session) -> int:
    from reelaff.jobs.queue import JobQueue
    from reelaff.storyboard.pipeline import ASSEMBLE_JOB

    changed = 0
    for video in session.exec(select(Video).where(Video.rebuild_pending == True)).all():  # noqa: E712
        scenes = list(session.exec(select(Scene).where(Scene.video_id == video.id)).all())
        if video.status != VideoStatus.DRAFT or not scenes:
            video.rebuild_pending = False
        elif all(s.status == SceneStatus.DONE for s in scenes):
            video.rebuild_pending = False
            video.status, video.render_error = VideoStatus.RENDERING, None
            session.add(video)
            session.commit()
            JobQueue(session).enqueue(ASSEMBLE_JOB, {"video_id": video.id}, max_attempts=1)
            changed += 1
            continue
        elif any(s.status == SceneStatus.FAILED for s in scenes) and not any(
            s.status in BUSY or s.status == SceneStatus.QUEUED for s in scenes
        ):
            video.rebuild_pending = False  # lỗi hiện ở từng cảnh; người dùng sửa rồi dựng lại
        else:
            continue
        session.add(video)
        session.commit()
        changed += 1
    return changed
