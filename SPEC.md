Family Check-In — Kafka Project Spec
Nov 24, 2026 · @Justin Hwang
Overview
Family Check-In is a shared habit tracker where every check-in is a Kafka event that several independent services react to. Family members log daily habits (a walk, water, reading), and everyone sees streaks, a weekly leaderboard, and live notifications.
• Real users: start with family, then friends or BJJ teammates. Target: 5 active users by launch, 10–20 after a month.
• Why Kafka: one check-in has to trigger several things at once (streak, leaderboard, notification). Publishing it once to Kafka lets each service react on its own, so one crashing never blocks the others, and events can be replayed.
• Why this project: it rebuilds the exact skills from the J.B. Hunt internship — an event-driven service, new event types, data mapping, monitoring, and releases — on a system you own end to end.
Goals and non-goals
Goals
• Relearn Kafka hands-on: producers, consumers, topics, partitions, consumer groups, offsets, and dead letter topics.
• Practice both messaging patterns: pub/sub (each service gets every event) and queue (workers in one group split the events).
• Ship a deployed app that real people use every day.
• Monitor it like production: dashboards, alerts, and handling your own incidents.
• Have a true, specific story for interviews and the resume.
Non-goals
• Massive scale. Traffic will be small; the point is the architecture, not the volume.
• A polished mobile app. A simple web app that works on a phone is enough.
• Kubernetes or multi-region setups. Keep infrastructure as simple as possible.
How I learn on this project
This is a learning project first: the goal is to understand Kafka well enough to explain and defend every part of it, not just to ship an app. I learn best by seeing user flows, so every stage starts with one.
For every stage:

1.  See the flow first. Before any code, walk through a user flow step by step: what the user does, which service handles it, and the exact output of each step (the request, the event JSON, the partition and offset, the database row before and after).
2.  Predict. Write down what I think will happen before running anything.
3.  Build the smallest version. One step of the flow at a time, checking that each step's output matches the flow.
4.  Break it on purpose. Stop a service, send a bad event, add a worker, and watch how the flow changes.
5.  Explain it. Say the flow out loud in my own words, without notes.
    How Claude helps:
    • Shows a step-by-step user flow (with outputs) at the start of each stage
    • Guides me question by question and gives hints instead of full code for anything Kafka-related
    • Can write setup files (Docker Compose, config, frontend boilerplate) to save time
    • Quizzes me after each stage using the learning checkpoints below
    Architecture
    The API only publishes; three services each read every event on their own and never call each other.
    If the Notification Service goes down, streaks and the leaderboard keep updating, and notifications catch up from their saved offset when it restarts.
    Events and Kafka setup
    One main topic, habit-events, with 3 partitions keyed by userId, so each person's events stay in order while three workers can share the load.
    Example event (v1):
    {
    "eventId": "e7c1-...",
    "type": "HABIT_CHECKED_IN",
    "version": 1,
    "userId": "mom",
    "familyId": "fam-01",
    "habit": "walk",
    "amount": 40,
    "unit": "minutes",
    "occurredAt": "2026-12-01T07:10:00-05:00"
    }
    Event types
    Type
    When it's sent
    Added in stage
    HABIT_CHECKED_IN
    Someone logs a habit
    1
    HABIT_SKIPPED
    Someone marks a day as skipped
    4
    GOAL_CHANGED
    Someone changes a daily target
    4
    HABIT_UNDONE
    Someone takes back today's check-ins or rest day for a habit
    5
    Topics
    Topic
    Partitions
    Purpose
    habit-events
    3
    Every check-in, skip and goal change
    habit-events-dlt
    1
    Dead letter topic for events that fail processing
    Consumer groups
    Group
    Reads
    Pattern it shows
    streak-service
    habit-events
    Pub/sub: gets every event
    leaderboard-service
    habit-events
    Pub/sub: gets every event
    notification-service (2 workers)
    habit-events
    Queue: the two workers split events
    Rules to follow
    • Every event has an eventId, so consumers can skip duplicates (Kafka can deliver an event more than once).
    • Every event has a version, so new fields never break older consumers.
    • Consumers ignore event types they don't know instead of crashing.
    Services and features
    Four services, each with one job. Only the API takes requests; the other three just listen to Kafka.
    Service
    Job
    Stores data in
    Example
    Check-In API
    Takes check-ins from the web app, validates them, publishes to habit-events; serves read endpoints
    Reads Postgres
    POST /checkins, GET /families/{id}/leaderboard
    Streak Service
    Updates each user's current and best streak
    Postgres streaks table
    Mom: 4 days → 5 days
    Leaderboard Service
    Keeps weekly totals per user
    Postgres weekly_totals table
    Mom: 120 → 160 minutes this week
    Notification Service
    Tells the family about check-ins and milestones
    None (sends only)
    "Mom walked 40 min"
    User-facing features (MVP)
    [ ] Sign in and join a family with an invite code
    [ ] Pick habits and daily targets
    [ ] One-tap check-in
    [ ] Family feed of today's check-ins
    [ ] Streaks per person
    [ ] Weekly leaderboard that resets Monday
    [ ] Notification when someone checks in or hits a 7-day streak
    Nice to have later: weekly summary email, reminders at a set time, small stakes or rewards for hitting goals.
    Tech stack
    Python and FastAPI for every backend service, so the focus stays on Kafka concepts instead of framework setup. Later, one service (such as the Streak Service) can be rewritten in Java to connect back to the internship stack; services only talk through Kafka, so mixing languages works.
    Layer
    Choice
    Why
    Backend
    Python 3.12, FastAPI
    Fast to build; already familiar from past projects
    Kafka library
    confluent-kafka
    Widely used, well-documented Python client
    Messaging
    Apache Kafka (Docker locally, a managed Kafka in the cloud)
    The core of the project
    Database
    PostgreSQL
    Streaks, totals, users
    Frontend
    React (simple, phone-friendly)
    Enough for real users
    Local setup
    Docker Compose
    Kafka, Postgres and services start with one command
    Monitoring
    Prometheus + Grafana
    Same tools as the internship
    CI/CD
    GitHub Actions
    Build, test, deploy on every push
    Hosting
    One small cloud VM or a container host
    Cheap and simple
    Optional later
    One service rewritten in Java / Spring Boot
    Ties the project back to the internship stack
    Open question: which managed Kafka to use in the cloud. Check current free tiers and pricing before Stage 5, since they change often.
    Build stages
    Seven stages, each ending in something that works. Don't start a stage until the last one's "done when" is true.
    Stage
    Build
    Done when
    Internship skill it rebuilds
6.  Hello Kafka
    Kafka in Docker; a producer sends one event, a consumer prints it
    You see your event printed in the consumer
    Kafka basics
7.  First real flow
    Check-In API publishes; Streak Service saves to Postgres
    A POST /checkins updates a streak in the database
    Event → database mapping
8.  Pub/sub and queue
    Add Leaderboard and Notification services; run 2 notification workers
    One event updates all three; the two workers split notifications with no duplicates
    Consumer groups, scaling
9.  New event types
    Add HABIT_SKIPPED and GOAL_CHANGED; add a dead letter topic
    Old and new events both work; a bad event lands in the DLT instead of crashing a service
    "Added support for new event types", "fixed data-mapping bugs"
10. Real users
    React app, deploy to the cloud, invite family
    5 people check in on 5 different days
    Running a live system
11. Monitoring
    Grafana dashboard and alerts
    An alert fires when consumer lag or errors pass a limit, and you fix it
    "Watched Grafana alerts, handled incidents"
12. CI/CD
    GitHub Actions pipeline with tests and a health check after deploy
    A push to main deploys on its own and confirms the service is healthy
    "Ran the release process"
    A good pace with about 1–2 hours a day is roughly one stage a week, so about two months total.
    Monitoring, reliability and releases
    Treat the app like production: watch a few key numbers, set alerts, and write down every incident.
    Dashboard and alerts
    Metric
    What it tells you
    Alert when
    Consumer lag (per group)
    How far behind a service is
    Over 100 events for 5 minutes
    Events per minute
    Whether check-ins are flowing
    Zero during a normal morning
    Processing errors
    Events that failed
    Any error in 5 minutes
    Events in the DLT
    Bad events set aside
    Any new event
    API error rate
    Whether users can check in
    Over 1% of requests
    The alert limits are starting guesses; adjust them once you see real traffic.
    Reliability rules
    • Commit a consumer's offset only after the event is fully processed, so a crash replays it instead of losing it.
    • Make each consumer safe to run twice on the same event (check eventId).
    • Retry a failed event a few times, then send it to the DLT.
    Incident log
    For each incident, write the date, what broke, how you noticed, the fix, and the time to fix. This becomes your real interview material and lets you measure improvement.
    Release pipeline
13. Push to main
14. Build and run unit tests
15. Run an integration test with a real Kafka in a container
16. Deploy
17. Health check: the service is up and its consumer lag is falling
    Learning checkpoints and resume framing
    After each stage, you should be able to answer these out loud without notes.
    [ ] What is a topic, a partition, and an offset? Use the conveyor belt analogy.
    [ ] With 3 partitions and 4 workers in one group, what does the 4th worker do? Why?
    [ ] What's the difference between pub/sub and a queue in Kafka? How do consumer groups control it?
    [ ] Why key events by userId? What breaks if you don't?
    [ ] What happens if a consumer crashes halfway through an event?
    [ ] How did you add a new event type without breaking old consumers?
    [ ] What is consumer lag, and what did you do the first time it alerted?
    [ ] Why Kafka instead of just writing to the database? (Answer: independent services, failure isolation, replay — and admit it's more than this traffic needs.)
    Resume bullet template (fill in only real numbers once you have them):
    Built Family Check-In, an event-driven habit tracker in Python/FastAPI and Kafka used daily by [N] people; [N] independent consumer services process check-in events with a dead letter topic, Grafana alerting on consumer lag, and CI/CD through GitHub Actions.
    Keep the numbers honest. "Used by 12 people" with a strong technical story beats an inflated number that falls apart in an interview.
