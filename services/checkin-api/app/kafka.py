"""The Kafka producer. The only file in the API that imports confluent_kafka."""

import json
import threading

from confluent_kafka import Message, Producer

from app.core.config import KAFKA_BOOTSTRAP

# acks=all: the broker only says "saved" once every in-sync copy has it.
producer = Producer({"bootstrap.servers": KAFKA_BOOTSTRAP, "acks": "all"})


class PublishError(Exception):
    """The broker rejected the event, or didn't answer in time."""


def send_and_wait(topic: str, key: str, event: dict) -> Message:
    """Publish one event and block until the broker confirms it.

    Waits for the broker's receipt before returning: answering 202 while the
    note was still in the buffer could lose it if the API then crashed.
    """
    receipt: dict = {}
    done = threading.Event()

    def on_delivery(err, msg):
        receipt["err"], receipt["msg"] = err, msg
        done.set()

    producer.produce(topic, key=key.encode(), value=json.dumps(event).encode(), callback=on_delivery)
    producer.flush(timeout=10)
    if not done.is_set() or receipt.get("err"):
        raise PublishError(str(receipt.get("err") or "timeout"))
    return receipt["msg"]
