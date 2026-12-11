# GBO Inspection — Backend

Backend and deployment infrastructure for the GBO Inspection system.

## Architecture

The repository is split into two independent projects:

- **Project 1 (`gbo-project1`)** — FastAPI backend, PostgreSQL, Valkey, Nginx and Docker Compose.
- **Project 2 (`gbo-project2`)** — Next.js frontend built with React, TypeScript and Feature-Sliced Design.

The frontend is built from the sibling `gbo-project2` directory by Docker Compose.

## Tech Stack

**Backend**
- Python
- FastAPI
- SQLAlchemy (async)
- Pydantic
- Alembic
- PostgreSQL
- Valkey

**Infrastructure**
- Docker
- Docker Compose
- Nginx

**Frontend**
- Next.js 16
- React 19
- TypeScript 5
- Feature-Sliced Design

Frontend source code is maintained in [`../gbo-project2`](../gbo-project2/).

## Features

- Authentication and session management
- Role-based access control
- Branch and user management
- Inspection record management
- File uploads and protected file access
- Monitoring information
- Database migrations
- Valkey-backed login rate limiting
- CSRF protection and security headers
- PostgreSQL and uploaded-file backups
- Docker-based deployment

## Backend Architecture

The backend follows a layered architecture:

- Models
- Repositories
- Schemas
- Services
- Routers

## Project Structure

```text
gbo-project1/
├── backend/
│   ├── app/
│   ├── tests/
│   ├── alembic/
│   ├── storage/
│   └── Dockerfile
├── nginx/
│   └── conf.d/
├── scripts/
│   └── backup.sh
├── compose.yaml
├── .env.example
└── README.md

gbo-project2/
├── app/
├── src/
├── public/
├── tests/
├── scripts/
├── Dockerfile
└── package.json
```

## Requirements

- Docker Engine
- Docker Compose plugin
- Git
- Node.js 24+ for local frontend development

## Installation

Clone the repository:

```bash
git clone https://github.com/Yernurchik/gbo_inspection.git
cd gbo_inspection/gbo-project1
```

Create the Docker environment file:

```bash
cp .env.example .env.docker
```

Configure PostgreSQL credentials and application settings in `.env.docker`.

The PostgreSQL password in `DATABASE_URL` must match `POSTGRES_PASSWORD`.

For a new database, `ALLOW_INITIAL_SETUP=true` permits initial administrator creation. Disable it after setup.

## Run with Docker Compose

From `gbo-project1`:

```bash
docker compose --env-file .env.docker config --quiet
docker compose --env-file .env.docker up -d --build
```

The Compose configuration builds:

- `backend` from `./backend`
- `frontend` from `../gbo-project2`
- `db` using PostgreSQL
- `valkey` for rate limiting
- `nginx` as the reverse proxy

The application is available at:

```text
http://127.0.0.1:8081
```

The host port is configured in `compose.yaml`.

## API and Routing

- `/api/` — requests are routed by Nginx directly to FastAPI.
- `/` — frontend requests are routed to Next.js.
- `/files/[id]` — protected file requests are handled by the frontend proxy and backend.

The frontend uses `GBO_API_URL=http://backend:8000` inside the Docker network.

## Testing

Backend:

```bash
cd backend
pytest
```

Frontend:

```bash
cd ../gbo-project2
npm ci
npm run typecheck
npm run check:fsd
npm run build
npm test
```

## Backups

The backup script creates PostgreSQL and uploaded-file archives:

```bash
cd ~/gbo_inspection/gbo-project1
bash scripts/backup.sh
```

Backups are stored in `gbo-project1/backups/`.

The script verifies the generated backups and removes automatic backups older than 14 days.

## Security

- Never commit `.env.docker` or other files containing secrets.
- Use strong PostgreSQL credentials.
- Do not expose PostgreSQL or Valkey publicly.
- Configure HTTPS and secure cookies before production deployment.
- Keep uploaded files outside the public web root.
- Keep initial administrator setup disabled after creating the first administrator.

## License

No license has been specified yet.