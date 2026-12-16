import pytest
from fastapi.testclient import TestClient
from sqlmodel import Session

from reelaff.config import Settings
from reelaff.db import init_db, make_engine
from reelaff.main import create_app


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
def client():
    app = create_app(Settings(database_url="sqlite://", _env_file=None))
    with TestClient(app) as c:
        yield c
