# CHAUTARI

A hierarchical academic communication and collaboration platform. A bubble-tree
ecosystem (Campus → Program → Semester → Section → Subject) with role-based
permissions, forums (Notice / Discussion / Poll), chat rooms, and direct messages.

## Stack

- **Backend** — Django 6 + DRF, PostgreSQL, JWT auth, MPTT for the bubble tree
- **Frontend** — React + TypeScript + Vite, TanStack Query, Tailwind, Zustand
- **Infra** — Docker Compose (Postgres, Redis, backend, frontend)

## Quick start (Docker)

```bash
docker compose up -d                                  # build + start everything
docker compose exec backend python manage.py seed    # optional: load fake data
```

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
│   ├── bubbles/    MPTT tree + memberships + permission helpers
│   ├── forums/     Forum / Post / Comment / Poll / Vote
│   └── chat/       Rooms + DMs (HTTP polling for now)
├── chautari/       Django project settings + URLs
└── requirements.txt

frontend/
└── src/
    ├── api/        Typed client + endpoints + JWT refresh interceptor
    ├── stores/     Zustand auth store
    ├── components/ AppShell, BubbleTree, Avatar, Modal, ...
    └── pages/      auth, bubbles, forums, chat, profile
```
