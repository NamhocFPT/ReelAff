"""Client Facebook Graph API — đăng Reels lên Fanpage + bình luận đầu tiên.

Luồng Reels Publishing API (3 pha): start -> upload (rupload) -> finish.
Cần Page access token có quyền pages_manage_posts, pages_read_engagement,
pages_show_list (và publish_video). Kiểm chứng lại với tài liệu Meta khi bật thật.
"""

from pathlib import Path
from typing import Protocol

import httpx


class FacebookApiError(RuntimeError):
    pass


class ReelPublisher(Protocol):
    def publish_reel(self, video_path: Path, description: str) -> str:
        """Đăng Reel, trả về video_id."""
        ...

    def comment(self, object_id: str, message: str) -> str:
        """Bình luận dưới bài/Reel, trả về comment_id."""
        ...


class FacebookGraphClient:
    def __init__(
        self,
        page_id: str,
        page_token: str,
        graph_version: str = "v21.0",
        http: httpx.Client | None = None,
    ) -> None:
        self.page_id = page_id
        self.token = page_token
        self.version = graph_version
        self.http = http or httpx.Client(timeout=120)
        self.base = f"https://graph.facebook.com/{graph_version}"

    def page_name(self) -> str:
        """Kiểm tra Page ID + token: GET /{page-id}?fields=id,name. Lỗi -> FacebookApiError."""
        try:
            res = self.http.get(
                f"{self.base}/{self.page_id}",
                params={"fields": "id,name", "access_token": self.token},
            )
        except httpx.HTTPError as e:
            raise FacebookApiError(f"Không kết nối được Facebook: {e}") from e
        body = res.json() if res.content else {}
        if res.status_code >= 400 or "error" in body:
            msg = (body.get("error") or {}).get("message", f"HTTP {res.status_code}")
            raise FacebookApiError(f"Facebook báo lỗi: {msg}")
        return body.get("name", "")

    def publish_reel(self, video_path: Path, description: str) -> str:
        start = self.http.post(
            f"{self.base}/{self.page_id}/video_reels",
            data={"upload_phase": "start", "access_token": self.token},
        )
        start.raise_for_status()
        video_id = start.json()["video_id"]

        data = video_path.read_bytes()
        upload = self.http.post(
            f"https://rupload.facebook.com/video-upload/{self.version}/{video_id}",
            headers={
                "Authorization": f"OAuth {self.token}",
                "offset": "0",
                "file_size": str(len(data)),
            },
            content=data,
        )
        upload.raise_for_status()

        finish = self.http.post(
            f"{self.base}/{self.page_id}/video_reels",
            data={
                "upload_phase": "finish",
                "video_id": video_id,
                "video_state": "PUBLISHED",
                "description": description,
                "access_token": self.token,
            },
        )
        finish.raise_for_status()
        return video_id

    def comment(self, object_id: str, message: str) -> str:
        res = self.http.post(
            f"{self.base}/{object_id}/comments",
            data={"message": message, "access_token": self.token},
        )
        res.raise_for_status()
        return res.json()["id"]
