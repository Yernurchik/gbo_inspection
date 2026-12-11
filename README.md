# GBO Inspection

A digital inspection and registry management system.

This repository contains two related but independently structured applications.

## Repository structure

| Directory | Description | Technology |
|---|---|---|
| [gbo-project1](./gbo-project1/) | Main application with backend, frontend and Docker infrastructure | FastAPI, PostgreSQL, Next.js, Valkey, Nginx |
| [gbo-project2](./gbo-project2/) | Separate Next.js application with Feature-Sliced Design architecture | Next.js, React, TypeScript |

## Project 1 — Main application

The main application provides the backend API, database, frontend and deployment infrastructure.

See [gbo-project1/README.md](./gbo-project1/README.md) for setup and deployment instructions.

## Project 2 — Next.js application

A separate application containing its own pages, API routes, shared components, entities, features and widgets.

See [gbo-project2/README.md](./gbo-project2/README.md) for details and setup instructions.

## Requirements

Requirements depend on the application:

- Docker and Docker Compose for the main application.
- Node.js and npm for Next.js development.
- Python for local backend development.

Refer to each project's README for exact versions and commands.

## Security

- Environment files containing secrets are not included.
- Use the provided `.env.example` files as templates.
- Database backups, user uploads, dependencies and build artifacts are excluded from Git.

## License

No license has been specified yet.
