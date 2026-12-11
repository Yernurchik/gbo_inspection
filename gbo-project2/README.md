# GBO Inspection — Frontend

Frontend application for the GBO Inspection system.

This project contains the user interface and communicates with the FastAPI backend maintained in `gbo-project1`.

## Technology stack

- Next.js 16
- React 19
- TypeScript 5
- Node.js 24+
- Feature-Sliced Design
- CSS

## Architecture

The frontend is organized using Feature-Sliced Design.

```text
gbo-project2/
├── app/          # Next.js routes, layouts and API proxy routes
├── src/
│   ├── _app/     # Application configuration
│   ├── _pages/   # Page composition
│   ├── entities/ # Business entities
│   ├── features/ # User interactions and business features
│   ├── shared/   # Shared utilities and UI
│   └── widgets/  # Composite interface components
├── public/       # Static assets
├── scripts/      # Development and validation scripts
├── tests/        # Frontend tests
├── Dockerfile
└── README.md
```

## Backend integration

The backend is maintained separately in `gbo-project1/backend`.

The frontend communicates with the FastAPI API through HTTP requests and Next.js proxy routes.

Configure the backend URL using `GBO_API_URL`.

For local development:

```dotenv
GBO_API_URL=http://127.0.0.1:8000
```

Inside Docker Compose:

```dotenv
GBO_API_URL=http://backend:8000
```

See `.env.example` for the frontend environment template.

## Local development

Requirements: Node.js 24+ and npm.

```bash
npm ci
npm run dev
```

The development server uses port `3080` by default.

## Validation

```bash
npm run typecheck
npm run check:fsd
npm run build
npm test
```

Run the build before tests because the proxy test starts the production Next.js server.

## Docker deployment

Docker deployment is managed by Project 1.

From the repository root:

```bash
cd gbo-project1
docker compose --env-file .env.docker up -d --build
```

The Compose configuration builds this frontend from `../gbo-project2` and connects it to the FastAPI backend through the internal Docker network.

## Responsibilities

This project is responsible for:

- User interface and navigation
- Authentication interface
- Registry and record management screens
- Branch and user management screens
- Documents and monitoring screens
- Communication with the backend API

Database management, authentication logic, persistence, migrations and file storage belong to Project 1.

## License

No license has been specified yet.