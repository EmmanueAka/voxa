from datetime import datetime
from typing import Optional
from sqlmodel import Field, Session, SQLModel, create_engine

DATABASE_URL = "sqlite:///./voxa_auth.db"
engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})


class OtpSession(SQLModel, table=True):
    phone_number: str = Field(primary_key=True)
    code: str
    channel: str
    expires_at: datetime
    verified: bool = False


class User(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    phone_number: str = Field(unique=True, index=True)
    auth_token: Optional[str] = None
    display_name: Optional[str] = None


def init_db():
    SQLModel.metadata.create_all(engine)


def get_session():
    with Session(engine) as session:
        yield session
