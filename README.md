# CHAUTARI

A hierarchical academic communication platform, presented as a campus notice
board. Every group on campus (Campus → Program → Semester → Section → Subject)
is a **bubble**; each bubble holds **forums** (Notice / Discussion / Poll), and
what you see of them is a **board**.

## The four words

The whole app uses these consistently, and so should you when reading the code:

| Word | Means |
|---|---|
| **bubble** | a place: Section A, DBMS, the campus itself |
| **forum** | a container for one kind of post inside a bubble |
| **post** | a notice, a discussion or a poll |
| **board** | a *feed*: your home board, or a bubble's board |

## What it does

- **Bubble tree** with permissions that inherit downward
- **Forums**: notices (moderators post, everyone reads), discussions, polls
- **Notices must be acknowledged.** A notice sits on your board until you clear
  it, and its author sees how many people have
- **Moderation**: moderators *take down*, authors *delete*. Removal is
  reversible, attributed and recorded, plus a report queue
- **Cross-bubble sharing**: a post can be invited into a sibling bubble, and
  that bubble's moderators decide whether to carry it
- **The drawer**: everything ever posted in your bubbles, searchable
- Chat rooms and direct messages, join requests, profiles, roles, Django admin

## Stack

- **Backend**: Django 6 + DRF, PostgreSQL, JWT auth, MPTT for the bubble tree
- **Frontend**: React + TypeScript + Vite, TanStack Query, Tailwind, Zustand
- **Infra**: Docker Compose (Postgres, backend, frontend)

## Quick start (Docker)

```bash
docker compose up -d                                  # build + start everything
docker compose exec backend python manage.py seed    # optional: load fake data
```

> **Editing `frontend/tailwind.config.js`?** Restart the frontend container.
> Tailwind resolves the config once at startup and the bind mount does not
> invalidate it, so a new colour or token stays missing until
> `docker compose restart frontend`. Everything else hot-reloads normally.

Then open:

- **App**         → http://localhost:5173
- **Admin panel** → http://localhost:5173/admin/  (or http://localhost:8000/admin/)
- **API docs**    → http://localhost:8000/api/docs/

If you ran `seed`, log in as `staff` / `chautari123`.

## Creating your first admin

```bash
docker compose exec backend python manage.py createsuperuser
```

Any Django superuser is automatically a CHAUTARI Staff (role auto-set in
`User.save()`).

## Common commands

```bash
docker compose ps                                    # what's running
docker compose logs -f backend                       # tail backend logs
docker compose exec backend bash                     # shell into backend
docker compose exec backend python manage.py shell  # Django shell
docker compose exec backend python manage.py migrate
docker compose down                                  # stop, keep data
docker compose down -v                               # stop + nuke volumes
```

## Host port conflicts

The published ports are overridable, since another project on the same machine
may already own one. Defaults: db `5434`, backend `8000`, frontend `5173`.
To change one, set it in `.env`:

```bash
DB_HOST_PORT=5435
```

These affect only how you reach the stack *from the host*: the services
always reach each other over the compose network on their internal ports
(`db:5432`, `backend:8000`), so nothing else needs updating.

Worth knowing: when a published port is already taken, Docker may leave the
container **running but detached from the network**. Postgres then reports
healthy (`pg_isready` uses a local socket) while the backend dies with
`could not translate host name "db" to address`. If you see that DNS error,
suspect a port collision rather than a DNS problem, and check:

```bash
docker ps -a --format '{{.Names}}\t{{.Ports}}'   # who owns the port
```

## Native dev (no Docker)

If you'd rather run it natively:

```bash
# backend
python -m venv venv && source venv/bin/activate
pip install -r backend/requirements.txt
cd backend && python manage.py migrate && python manage.py runserver

# frontend (in another shell)
cd frontend && npm install && npm run dev
```

The Vite proxy points at `http://127.0.0.1:8000` by default, so it just works.

## Project structure

```
backend/
├── apps/
│   ├── accounts/   custom User + roles, JWT auth
│   ├── bubbles/    MPTT tree, memberships, permission helpers
│   ├── forums/     Forum / Post / Comment / Poll / Vote
│   │               + Report, PostRead, PostShare
│   └── chat/       Rooms + DMs (HTTP polling for now)
├── chautari/       Django project settings + URLs
└── requirements.txt

frontend/
└── src/
    ├── api/        Typed client + endpoints + JWT refresh interceptor
    ├── stores/     Zustand auth store
    ├── components/ AppShell, PostBits (the cards), Compose, ChatDrawer,
    │               ModerationBits, Confirm, Modal, Avatar
    └── pages/      Home (the Everything board), Drawer, bubbles, forums,
                    chat, moderation, profile, auth
```

## Tests

```bash
docker compose exec backend python manage.py test     # 73 tests
```

They cover the permission model and the API: visibility, write scope,
moderation, read state and sharing. There are no frontend tests.
