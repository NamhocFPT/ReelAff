"""Client Facebook Graph API — đăng Reels lên Fanpage + bình luận đầu tiên.

Luồng Reels Publishing API (3 pha): start -> upload (rupload) -> finish.
Cần Page access token có quyền pages_manage_posts, pages_read_engagement,
pages_show_list (và publish_video). Kiểm chứng lại với tài liệu Meta khi bật thật.
"""

from pathlib import Path
from typing import Protocol

import httpx


class FacebookApiError(RuntimeError):
    """Lỗi Graph API. `kind`: timeout | network | graph; `code`/`subcode` theo Graph API."""

    def __init__(
        self,
        message: str,
        kind: str = "graph",
        code: int | None = None,
        subcode: int | None = None,
        status: int | None = None,
    ) -> None:
        super().__init__(message)
        self.kind = kind
        self.code = code
        self.subcode = subcode
        self.status = status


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

    def _get(self, path: str, params: dict) -> dict:
        try:
            res = self.http.get(f"{self.base}/{path}", params=params)
        except httpx.TimeoutException as e:
            raise FacebookApiError(f"Facebook không phản hồi: {e}", kind="timeout") from e
        except httpx.ConnectError as e:
            kind = "ssl" if "CERTIFICATE_VERIFY_FAILED" in str(e) else "network"
            raise FacebookApiError(f"Không kết nối được Facebook: {e}", kind=kind) from e
        except httpx.HTTPError as e:
            raise FacebookApiError(f"Không kết nối được Facebook: {e}", kind="network") from e
        try:
            body = res.json() if res.content else {}
        except ValueError:
            body = {}
        if res.status_code >= 400 or "error" in body:
            err = body.get("error") or {}
            raise FacebookApiError(
                err.get("message", f"HTTP {res.status_code}"),
                code=err.get("code"),
                subcode=err.get("error_subcode"),
                status=res.status_code,
            )
        return body

    def page_info(self) -> dict:
        """Kiểm tra Page ID + token: GET /{page-id}?fields=id,name."""
        return self._get(self.page_id, {"fields": "id,name", "access_token": self.token})

    def page_name(self) -> str:
        return self.page_info().get("name", "")

    def token_info(self) -> dict:
        """debug_token: tự kiểm tra token (loại, quyền, hạn). Facebook có thể không cho phép."""
        body = self._get("debug_token", {"input_token": self.token, "access_token": self.token})
        return body.get("data") or {}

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
