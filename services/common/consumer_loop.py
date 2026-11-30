"""The Kafka consumer loop every service shares.

Each service only supplies:
  - its group name                 ("streak-service", "leaderboard-service", ...)
  - handlers: {event type: handle(conn, event) -> log line}
  - optionally its Postgres schema  (services that store nothing pass None)

The loop takes care of the reliability rules from SPEC.md:
  - move the bookmark only AFTER the job succeeded           (at least once)
  - database down? keep retrying, never move on               (nothing lost)
  - a bad event? retry a few times, then send it to the DLT   (never blocks the partition)
  - unknown event types are skipped, not crashed on           (versioning)
  - leave the group cleanly on `docker stop`                  (fast rebalance)
"""

import json
import logging
import os
import signal
import socket
import time
from collections.abc import Callable
from datetime import datetime, timezone

import psycopg
from confluent_kafka import Consumer, KafkaError, Producer

KAFKA_BOOTSTRAP = os.getenv("KAFKA_BOOTSTRAP", "localhost:9092")
DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://famtracker:famtracker@localhost:5433/famtracker")
TOPIC = os.getenv("TOPIC", "habit-events")
DLT_TOPIC = os.getenv("DLT_TOPIC", "habit-events-dlt")
MAX_ATTEMPTS = int(os.getenv("MAX_ATTEMPTS", "3"))

Handler = Callable[[psycopg.Connection | None, dict], str]


def setup_logging(name: str) -> logging.Logger:
    # Inside Docker the hostname is the container id: tells copies apart.
    worker = socket.gethostname()[:6]
    logging.basicConfig(level=logging.INFO, format=f"%(asctime)s {name}[{worker}] %(message)s", datefmt="%H:%M:%S")
    return logging.getLogger(name)


def connect_db(schema: str, log: logging.Logger) -> psycopg.Connection:
    while True:
        try:
            conn = psycopg.connect(DATABASE_URL, autocommit=True)
            conn.execute(schema)
            return conn
        except psycopg.OperationalError as e:
            log.info("waiting for Postgres... (%s)", str(e).splitlines()[0])
            time.sleep(2)


def claim_event(conn: psycopg.Connection, table: str, event_id: str) -> bool:
    """Record the eventId in this service's processed list (call inside the
    job's transaction). False means it was already there: a duplicate."""
    row = conn.execute(
        f"INSERT INTO {table} (event_id) VALUES (%s) ON CONFLICT DO NOTHING RETURNING event_id",
        (event_id,),
    ).fetchone()
    return row is not None


def run(group: str, handlers: dict[str, Handler], *, schema: str | None, log: logging.Logger) -> None:
    conn = connect_db(schema, log) if schema else None
    consumer = Consumer({
        "bootstrap.servers": KAFKA_BOOTSTRAP,
        "group.id": group,
        "auto.offset.reset": "earliest",
        "enable.auto.commit": False,
    })
    dlt = Producer({"bootstrap.servers": KAFKA_BOOTSTRAP, "acks": "all"})

    def send_to_dlt(msg, error: str) -> None:
        """Copy the original note, untouched, to the DLT with the reason attached
        as headers. Raises if the DLT write fails, so the bookmark won't move."""
        failed = {}
        dlt.produce(
            DLT_TOPIC,
            key=msg.key(),
            value=msg.value(),  # exact original bytes, even if they aren't JSON
            headers={
                "error": error[:500],
                "failed-group": group,
                "source": f"{msg.topic()}/p{msg.partition()}#{msg.offset()}",
                "failed-at": datetime.now(timezone.utc).isoformat(),
            },
            callback=lambda err, m: failed.update(err=err, where=m and f"#{m.offset()}"),
        )
        dlt.flush(10)
        if failed.get("err") or "where" not in failed:
            raise RuntimeError(f"could not write to DLT: {failed.get('err') or 'timeout'}")

    # Called on every rebalance: shows which columns this copy owns now.
    def on_assign(_c, partitions):
        log.info("🔀 rebalance: I now own partitions %s", sorted(p.partition for p in partitions) or "none (idle)")

    def on_revoke(_c, partitions):
        log.info("🔀 rebalance: giving up partitions %s", sorted(p.partition for p in partitions))

    consumer.subscribe([TOPIC], on_assign=on_assign, on_revoke=on_revoke)

    running = True

    def stop(*_):
        nonlocal running
        running = False

    signal.signal(signal.SIGTERM, stop)
    signal.signal(signal.SIGINT, stop)
    log.info("listening to %s as group '%s', handling %s", TOPIC, group, sorted(handlers))

    try:
        while running:
            msg = consumer.poll(1.0)
            if msg is None:
                continue
            if msg.error():
                if msg.error().code() != KafkaError._PARTITION_EOF:
                    log.warning("kafka error: %s", msg.error())
                continue

            where = f"p{msg.partition()}#{msg.offset()}"

            # 1) Can we even read it? Not JSON → straight to the DLT (retrying won't fix bytes).
            try:
                event = json.loads(msg.value())
                if not isinstance(event, dict):
                    raise ValueError("event is not a JSON object")
            except (json.JSONDecodeError, UnicodeDecodeError, ValueError) as e:
                send_to_dlt(msg, f"unreadable: {type(e).__name__}: {e}")
                consumer.commit(message=msg, asynchronous=False)
                log.error("%s ☠️  unreadable note → sent to %s", where, DLT_TOPIC)
                continue

            # 2) Not a type this service handles → skip it (versioning rule).
            handle = handlers.get(event.get("type"))
            if handle is None:
                consumer.commit(message=msg, asynchronous=False)
                log.info("%s ignoring type %r", where, event.get("type"))
                continue

            # 3) Do the job.
            #    Database down  → wait and retry forever: the event is fine, the DB isn't.
            #    Anything else  → retry MAX_ATTEMPTS times, then DLT so the partition isn't stuck.
            attempt = 0
            result = None
            while running:
                try:
                    result = handle(conn, event)
                    break
                except psycopg.OperationalError as e:
                    log.warning("%s database unavailable, retrying: %s", where, str(e).splitlines()[0])
                    time.sleep(3)
                    conn = connect_db(schema, log)
                except Exception as e:  # noqa: BLE001  (bad data, bug, ...)
                    attempt += 1
                    error = f"{type(e).__name__}: {e}"
                    if attempt < MAX_ATTEMPTS:
                        log.warning("%s failed (attempt %d/%d): %s", where, attempt, MAX_ATTEMPTS, error)
                        time.sleep(0.5 * attempt)
                        continue
                    send_to_dlt(msg, f"failed {MAX_ATTEMPTS}x: {error}")
                    result = f"☠️  failed {MAX_ATTEMPTS}x → sent to {DLT_TOPIC} ({error})"
                    break
            if result is None:
                break  # asked to stop mid-retry: leave without moving the bookmark

            consumer.commit(message=msg, asynchronous=False)  # bookmark moves LAST
            log.info("%s %s", where, result)
    finally:
        consumer.close()
        dlt.flush(5)
        if conn:
            conn.close()
        log.info("stopped")
