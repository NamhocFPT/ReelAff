"""Hàng đợi job đơn giản lưu trong DB (chạy trên máy cá nhân, 1 worker)."""

import json

from sqlmodel import Session, select

from reelaff.models import Job, JobStatus, utcnow


class JobQueue:
    def __init__(self, session: Session) -> None:
        self.session = session

    def enqueue(self, kind: str, payload: dict | None = None, max_attempts: int = 3) -> Job:
        job = Job(kind=kind, payload_json=json.dumps(payload or {}), max_attempts=max_attempts)
        self.session.add(job)
        self.session.commit()
        self.session.refresh(job)
        return job

    def claim_next(self, kind: str | None = None) -> Job | None:
        stmt = select(Job).where(Job.status == JobStatus.QUEUED)
        if kind:
            stmt = stmt.where(Job.kind == kind)
        job = self.session.exec(stmt.order_by(Job.id)).first()
        if job is None:
            return None
        job.status = JobStatus.RUNNING
        job.attempts += 1
        job.updated_at = utcnow()
        self.session.add(job)
        self.session.commit()
        self.session.refresh(job)
        return job

    def complete(self, job: Job) -> None:
        job.status = JobStatus.DONE
        job.error = None
        job.updated_at = utcnow()
        self.session.add(job)
        self.session.commit()

    def fail(self, job: Job, error: str) -> None:
        job.error = error
        job.status = JobStatus.FAILED if job.attempts >= job.max_attempts else JobStatus.QUEUED
        job.updated_at = utcnow()
        self.session.add(job)
        self.session.commit()

    @staticmethod
    def payload(job: Job) -> dict:
        return json.loads(job.payload_json)
