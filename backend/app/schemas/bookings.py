"""Concrete Prompt 4 response envelopes; shared wire objects remain in contracts."""

from datetime import date
from typing import Annotated, Literal, Self
from uuid import UUID

from pydantic import Field, StringConstraints, field_validator, model_validator

from app.schemas.contracts import (
    AgentSummary,
    BookingIdentity,
    BookingSnapshot,
    ContractModel,
    CursorPage,
    Invoice,
    InvoiceState,
    KeyResolution,
    Note,
    NotificationType,
    Suggestion,
    SupplierType,
    Task,
    UtcTimestamp,
)
from app.utils.booking_key import PartialKey, parse


class GroupInfo(ContractModel):
    cw_number: str
    supplier_name: str
    supplier_type: SupplierType
    station_code: str
    recurring_enabled: bool = True


class BookingItem(BookingSnapshot):
    supplier_name: str
    supplier_type: SupplierType
    my_pending_tasks: int = 0
    my_watching: bool = False
    my_folder_following: bool = False
    stale_hours: float | None = None

    def as_snapshot(self) -> BookingSnapshot:
        return BookingSnapshot.model_validate(
            self.model_dump(include=set(BookingSnapshot.model_fields))
        )


class BookingCreateRequest(ContractModel):
    booking_key: str = Field(min_length=1, max_length=100)
    supplier_name: str | None = Field(default=None, max_length=255)
    supplier_type: Literal["hotel", "transportation"] | None = None
    confirm_new: bool = False


class BookingLookup(ContractModel):
    booking_key: str | None
    display_key: str | None
    exists: bool
    version: int
    resolution: KeyResolution
    format_warning: str | None = None
    done_warning: str | None = None
    snapshot: BookingItem | None = None
    group: GroupInfo | None = None
    group_exists: bool = False
    suggestions: list[Suggestion] = []
    my_tasks: list[Task] = []
    invoices: list[Invoice] = []
    invoice_rules: dict[str, str | int] = {}
    history: CursorPage[Note]


class InvoiceWarning(ContractModel):
    invoice_number: str
    booking_keys: list[str]


class NoteSaveResponse(ContractModel):
    invoices: list[Invoice] | None = None
    skipped_duplicates: list[str] = []
    warnings: list[InvoiceWarning] = []
    my_watching: bool = False
    snapshot: BookingSnapshot
    note: Note


class FolderPatch(ContractModel):
    supplier_name: str | None = None
    supplier_type: SupplierType | None = None
    recurring_enabled: bool | None = None


class NotificationItem(BookingIdentity):
    id: int
    type: NotificationType
    merged_count: int = 1
    by_agent: AgentSummary | None
    note_id: int | None
    task_id: int | None
    created_at: UtcTimestamp
    read_at: UtcTimestamp | None


class NotificationList(ContractModel):
    items: list[NotificationItem]
    unread_count: int


class MutationResult(ContractModel):
    ok: bool = True


BOOKING_MODELS = (
    GroupInfo,
    BookingItem,
    BookingCreateRequest,
    BookingLookup,
    NoteSaveResponse,
    FolderPatch,
    NotificationItem,
    NotificationList,
    MutationResult,
)


class BookingClassification(ContractModel):
    supplier_type: Literal["hotel", "transportation"]
    expected_type: SupplierType | None = None


BOOKING_MODELS += (BookingClassification,)


FilterText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
ShortFilterText = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40)
]
ViewName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)]
BookingDate = Annotated[str, Field(pattern=r"^20[0-9]{2}-[0-9]{2}-[0-9]{2}$")]


class SavedBookingQuery(ContractModel):
    q: FilterText | None = None
    supplier: FilterText | None = None
    invoice: ShortFilterText | None = None
    invoice_state: InvoiceState | None = None
    status_code: ShortFilterText | None = None
    agent_id: str | None = Field(None, pattern=r"^[1-9][0-9]{0,15}$")
    station_code: str | None = Field(None, pattern=r"^[A-Z]{3}$")
    supplier_type: SupplierType | None = None
    period: str | None = Field(None, pattern=r"^20[0-9]{2}-(0[1-9]|1[0-2])$")
    date_from: BookingDate | None = None
    date_to: BookingDate | None = None
    is_done: Literal["true", "false"] | None = None
    stale: Literal["true", "false"] | None = None
    sort: Literal["updated_at_desc", "updated_at_asc"] | None = None

    @field_validator("invoice", mode="before")
    @classmethod
    def normalize_invoice(cls, value):
        return value.upper() if isinstance(value, str) else value

    @field_validator("agent_id")
    @classmethod
    def safe_agent_id(cls, value: str | None) -> str | None:
        if value is not None and int(value) > 2**53 - 1:
            raise ValueError("Use a valid agent ID.")
        return value

    @field_validator("date_from", "date_to")
    @classmethod
    def calendar_date(cls, value: str | None) -> str | None:
        if value is not None:
            date.fromisoformat(value)
        return value

    @model_validator(mode="after")
    def consistent_filters(self) -> Self:
        if self.date_from and self.date_to and self.date_from > self.date_to:
            raise ValueError("The start date must be on or before the end date.")
        if self.q and self.period:
            key = parse(self.q)
            if isinstance(key, PartialKey) and key.period != self.period[2:].replace("-", ""):
                raise ValueError("The search booking month must match the month filter.")
        return self


class SavedBookingViewInput(ContractModel):
    name: ViewName
    query: SavedBookingQuery


class SavedBookingView(SavedBookingViewInput):
    id: UUID


BOOKING_MODELS += (SavedBookingQuery, SavedBookingViewInput, SavedBookingView)
