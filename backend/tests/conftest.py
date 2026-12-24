import json

import httpx
import pytest
from cryptography.fernet import Fernet
from fastapi.testclient import TestClient
from sqlmodel import Session

from reelaff.config import Settings
from reelaff.db import init_db, make_engine
from reelaff.main import create_app
from reelaff.storyboard.pipeline import PipelineDeps
from tests.fakes import FakeRenderer, FakeTTS

PASSWORD = "matkhau123"


class FakeUpstream:
    """Giả lập Shopee GraphQL + Facebook Graph API. Không có lệnh gọi mạng thật nào trong test."""

    def __init__(self) -> None:
        self.requests: list[httpx.Request] = []
        self.shopee: dict[str, list[dict]] = {}  # tên query -> danh sách phản hồi lần lượt
        self.fb_status = 200
        self.fb_body: dict = {"id": "123", "name": "Review Nhanh"}
        self.fb_debug_status = 400  # mặc định Facebook không cho tự kiểm tra token
        self.fb_debug_body: dict = {"error": {"message": "not allowed", "code": 100}}
        self.raise_exc: Exception | None = None
        # Máy chủ khác (Pexels, Pixabay, CDN tải file): host -> hàm (request) -> Response
        self.hosts: dict = {}

    def queue(self, name: str, *payloads: dict) -> None:
        self.shopee.setdefault(name, []).extend(payloads)

    def handle(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request)
        if self.raise_exc:
            raise self.raise_exc
        if request.url.host in self.hosts:
            return self.hosts[request.url.host](request)
        if request.url.host == "open-api.affiliate.shopee.vn":
            query = json.loads(request.content)["query"]
            for name, queue in self.shopee.items():
                if name in query and queue:
                    payload = queue.pop(0) if len(queue) > 1 else queue[0]
                    return httpx.Response(200, json=payload)
            return httpx.Response(200, json={"errors": [{"message": "Invalid Signature"}]})
        if request.url.host == "graph.facebook.com":
            if request.url.path.endswith("/debug_token"):
                return httpx.Response(self.fb_debug_status, json=self.fb_debug_body)
            return httpx.Response(self.fb_status, json=self.fb_body)
        return httpx.Response(404)

    def shopee_queries(self) -> list[str]:
        return [
            json.loads(r.content)["query"]
            for r in self.requests
            if r.url.host == "open-api.affiliate.shopee.vn"
        ]


@pytest.fixture
def engine():
    eng = make_engine("sqlite://")
    init_db(eng)
    return eng


@pytest.fixture
def session(engine):
    with Session(engine) as s:
        yield s


@pytest.fixture
def upstream():
    return FakeUpstream()


@pytest.fixture
def settings(tmp_path):
    return Settings(
        database_url="sqlite://",
        encryption_key=Fernet.generate_key().decode(),
        data_dir=str(tmp_path),
        run_worker=False,
        anthropic_api_key=None,
        _env_file=None,
    )


@pytest.fixture
def renderer():
    return FakeRenderer()


@pytest.fixture
def pipeline(tmp_path, renderer):
    return PipelineDeps(
        media_root=tmp_path / "media",
        tts_factory=FakeTTS,
        transcriber_factory=lambda: None,
        renderer=renderer,
    )


@pytest.fixture
def splitter_box():
    """Thay bộ chia cảnh trong test: splitter_box["splitter"] = FakeSplitter(...)."""
    return {"splitter": None}


def claude_factory_for(upstream):
    """Client Claude thật (SDK) nhưng mọi request đi vào FakeUpstream (SDK dùng httpx2)."""
    import anthropic
    import httpx2

    def bridge(req: "httpx2.Request") -> "httpx2.Response":
        res = upstream.handle(
            httpx.Request(req.method, str(req.url), headers=dict(req.headers), content=req.read())
        )
        return httpx2.Response(res.status_code, headers=dict(res.headers), content=res.content)

    def make(api_key: str):
        transport = httpx2.MockTransport(bridge)
        return anthropic.Anthropic(
            api_key=api_key, http_client=httpx2.Client(transport=transport), max_retries=0
        )

    return make


@pytest.fixture
def gemini_box():
    """Nhà cung cấp Gemini giả: gemini_box["llm"] = FakeLLM(...) (None = chưa dùng được)."""
    return {"llm": None}


@pytest.fixture
def client(settings, upstream, pipeline, splitter_box, gemini_box):
    app = create_app(
        settings,
        http_factory=lambda: httpx.Client(transport=httpx.MockTransport(upstream.handle)),
        claude_factory=claude_factory_for(upstream),
        pipeline=pipeline,
        splitter_factory=lambda client=None: splitter_box["splitter"],
        gemini_factory=lambda api_key: gemini_box["llm"],
        run_worker=False,
    )
    with TestClient(app) as c:
        yield c


def register(client, email="an@example.com", name="An", password=PASSWORD):
    res = client.post(
        "/api/auth/register", json={"email": email, "name": name, "password": password}
    )
    assert res.status_code == 201, res.text
    return res.json()


@pytest.fixture
def auth_client(client):
    register(client)
    return client


def connect_shopee(client, app_id="123456", secret="shopee-secret-9876"):
    """Lưu khoá Shopee (force: không phụ thuộc kết quả kiểm tra) và trả về integration."""
    res = client.put(
        "/api/integrations/shopee", json={"public_id": app_id, "secret": secret, "force": True}
    )
    assert res.status_code == 200 and res.json()["saved"], res.text
    return res.json()["integration"]
