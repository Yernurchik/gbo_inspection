# GBO Inspection

A full-stack inspection and registry management system built with FastAPI, Next.js, PostgreSQL, and Docker.

## Overview

GBO Inspection is a web application for managing inspection records, branches, users, uploaded files, and monitoring information.

## Tech Stack

**Backend:** Python, FastAPI, SQLAlchemy, Pydantic, Alembic, PostgreSQL, Valkey.

**Frontend:** Next.js, React, TypeScript, Feature-Sliced Design.

**Infrastructure:** Docker, Docker Compose, Nginx.

## Features

- Authentication and session management
- Role-based access control
- Branch and user management
- Inspection record management
- File uploads and storage
- Monitoring information
- Database migrations
- Valkey-backed login rate limiting
- CSRF protection and security headers
- Docker-based deployment

## Architecture

The backend follows a layered architecture:

- Models
- Repositories
- Schemas
- Services
- Routers

The frontend follows Feature-Sliced Design principles.

## Project Structure

```text
gbo-project/
├── backend/
│   ├── app/
│   ├── tests/
│   └── alembic/
├── frontend/
├── nginx/
├── scripts/
├── compose.yaml
├── .env.example
├── .gitignore
└── README.md
```

## Getting Started

### Requirements

- Docker
- Docker Compose
- Git
- Node.js 24+ (for local frontend development and testing)

### Installation

```bash
git clone https://github.com/Yernurchik/gbo_inspection.git
cd gbo_inspection
cp .env.example .env.docker
```

Configure your environment variables and database credentials in `.env.docker`. The PostgreSQL password must match the password in `DATABASE_URL`.

Start the application:

```bash
docker compose --env-file .env.docker up -d --build
```

Open the application at:

`http://localhost:8080`

### Testing

Backend:

```bash
cd backend
pytest
```

Frontend:

```bash
cd frontend
npm ci
npm run typecheck
npm run check:fsd
npm test
npm run build
```

## Security

- Never commit environment files containing secrets.
- Use strong database credentials.
- Do not expose PostgreSQL or Valkey publicly.
- Configure HTTPS, secure cookies, and trusted hosts before production deployment.
- HTTPS/TLS is not included in the current Nginx configuration and must be configured separately.

## License

No license has been selected yet.