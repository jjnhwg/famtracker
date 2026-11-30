"""One function per event type: handle(conn, event) -> log line.

This service stores nothing, so handlers ignore `conn` (it's None).
"""

VERBS = {"walk": "walked", "reading": "read", "water": "drank"}


def name_of(event: dict) -> str:
    # userName was added later as an optional field: older events don't have it.
    return event.get("userName") or event["userId"].capitalize()


def send(event: dict, text: str) -> str:
    """'Sending' is a log line for now; a real channel (SMS, push) goes here later."""
    return f"📱 to family {event.get('familyId', '?')}: \"{text}\""


def on_checked_in(_conn, event: dict) -> str:
    who = name_of(event)
    verb = VERBS.get(event["habit"], f"did {event['habit']}")
    return send(event, f"{who} {verb} {event['amount']} {event.get('unit', '')} 🎉".replace("  ", " "))


def on_skipped(_conn, event: dict) -> str:
    who = name_of(event)
    reason = f" ({event['reason']})" if event.get("reason") else ""
    return send(event, f"{who} is taking a rest day from {event['habit']}{reason} 💤")


def on_goal_changed(_conn, event: dict) -> str:
    who = name_of(event)
    return send(event, f"{who} set a new goal: {event['habit']} {event['dailyTarget']} {event.get('unit', '')} a day 🎯")
