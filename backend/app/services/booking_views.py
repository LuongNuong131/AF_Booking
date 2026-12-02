from uuid import UUID

from pydantic import JsonValue, ValidationError
from sqlalchemy import select

from app.core.errors import ApiException
from app.models import User
from app.schemas.bookings import SavedBookingView, SavedBookingViewInput
from app.schemas.contracts import ErrorCode
from app.services.auth import AuthService
from app.services.session_cache import CurrentUser
from app.services.tasks import effective_settings

BOOKING_VIEW_LIMIT = 10


def saved_booking_views(settings: dict[str, JsonValue] | None) -> list[SavedBookingView]:
    stored = (settings or {}).get("booking_views")
    if not isinstance(stored, list):
        return []
    views: dict[UUID, SavedBookingView] = {}
    for item in stored[:BOOKING_VIEW_LIMIT]:
        try:
            view = SavedBookingView.model_validate(item)
        except ValidationError:
            continue
        views.setdefault(view.id, view)
    return list(views.values())


async def change_booking_views(
    auth: AuthService,
    user: CurrentUser,
    view_id: UUID,
    body: SavedBookingViewInput | None,
) -> list[SavedBookingView]:
    async with auth.mutation(user.id) as session:
        live = AuthService.require_live_row(
            await session.scalar(select(User).where(User.id == user.id).with_for_update()), user
        )
        views = {view.id: view for view in saved_booking_views(live.settings)}
        current = views.get(view_id)
        replacement = (
            SavedBookingView(id=view_id, name=body.name, query=body.query)
            if body is not None
            else None
        )
        if current == replacement:
            return list(views.values())
        if replacement is None:
            del views[view_id]
        else:
            if current is None and len(views) >= BOOKING_VIEW_LIMIT:
                raise ApiException(
                    ErrorCode.VALIDATION_ERROR,
                    message="You can save up to 10 booking views.",
                    details={"reason": "booking_view_limit_reached", "limit": BOOKING_VIEW_LIMIT},
                )
            views[view_id] = replacement
        result = list(views.values())
        settings = effective_settings(live.settings, auth.settings.business_timezone)
        settings["booking_views"] = [
            view.model_dump(mode="json", exclude_none=True) for view in result
        ]
        live.settings = settings
    return result
