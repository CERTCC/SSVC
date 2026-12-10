"""RFC 3339 timestamp validation for SSVC objects."""

import json
from datetime import datetime, timedelta, timezone

import pytest
from pydantic import ValidationError

from ssvc._mixins import _Timestamped
from ssvc.selection import SelectionList


def make_timestamped(model, **kwargs):
    if model is SelectionList:
        kwargs["selections"] = [
            {
                "namespace": "test",
                "key": "E",
                "version": "1.0.0",
                "values": [{"key": "N"}],
            }
        ]
    return model(**kwargs)


@pytest.mark.parametrize("model", [_Timestamped, SelectionList])
@pytest.mark.parametrize(
    "timestamp",
    [datetime(2026, 12, 8, 12, 30), "2026-12-08T12:30:00", "2026-12-08"],
)
def test_timestamp_requires_timezone(model, timestamp):
    with pytest.raises(ValidationError):
        make_timestamped(model, timestamp=timestamp)


@pytest.mark.parametrize("model", [_Timestamped, SelectionList])
@pytest.mark.parametrize(
    "timestamp",
    [
        "2026-12-08T12:30:00Z",
        "2026-12-08T12:30:00+05:30",
        "2026-12-08T12:30:00-04:00",
        datetime(2026, 12, 8, 12, 30, tzinfo=timezone.utc),
    ],
)
def test_timestamp_preserves_instant_and_offset(model, timestamp):
    obj = make_timestamped(model, timestamp=timestamp)
    expected = (
        datetime.fromisoformat(timestamp)
        if isinstance(timestamp, str)
        else timestamp
    )
    serialized = json.loads(obj.model_dump_json())["timestamp"]
    parsed = datetime.fromisoformat(serialized)
    assert parsed == expected
    assert parsed.utcoffset() == expected.utcoffset()
    restored = model.model_validate_json(obj.model_dump_json())
    assert restored.timestamp == expected


@pytest.mark.parametrize("model", [_Timestamped, SelectionList])
def test_missing_timestamp_defaults_to_aware_utc(model):
    before = datetime.now(timezone.utc)
    obj = make_timestamped(model)
    after = datetime.now(timezone.utc)
    assert obj.timestamp.utcoffset() == timedelta(0)
    assert before <= obj.timestamp <= after
