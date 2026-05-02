# ProjectFlow

ProjectFlow is a full-stack project and task management web app. Users can sign up, create projects, add team members, assign tasks, update task status, and track project progress with role-based access control.

## Features

- Signup and login with JWT authentication
- Admin and Member roles
- Project creation and deletion
- Team member management
- Task creation, assignment, priority, due date, and status tracking
- Dashboard metrics for total, completed, in-progress, and overdue tasks
- Optimistic UI updates for faster status changes
- REST API backend with validation
- PostgreSQL database with Prisma ORM
- Railway-ready deployment configuration

## Tech Stack

- Frontend: React, Vite, TypeScript
- Backend: Node.js, Express, TypeScript
- Database: PostgreSQL
- ORM: Prisma
- Authentication: JWT, bcrypt
- Validation: Zod
- Deployment: Railway

## Roles

Admin users can:

- Create and delete projects
- Add team members
- Create tasks
- Assign tasks
- Update any project task

Member users can:

- View projects where they are a member
- View project tasks
- Update the status of tasks assigned to them

## Project Structure

```text
.
├── prisma/
│   ├── schema.prisma
│   └── migrations/
├── src/
│   ├── client/
│   │   ├── App.tsx
│   │   ├── api.ts
│   │   ├── main.tsx
│   │   └── styles.css
│   └── server/
│       ├── index.ts
│       ├── routes/
│       ├── middleware/
│       ├── db.ts
│       ├── env.ts
│       └── validation.ts
├── docker-compose.yml
├── railway.toml
├── package.json
└── README.md
```

## Environment Variables

Create a `.env` file in the project root:

```env
DATABASE_URL="postgresql://projectflow:projectflow@localhost:5432/projectflow?schema=public"
JWT_SECRET="replace-with-a-long-random-secret"
PORT=3000
FRONTEND_URL="http://localhost:5173"
```

Generate a strong JWT secret:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## Local Setup

Install dependencies:

```powershell
npm install
```

Start PostgreSQL with Docker:

```powershell
docker compose up -d postgres
```

Run Prisma migrations:

```powershell
npm run prisma:migrate
```

Start the app:

```powershell
npm run dev
```

Open the frontend:

```text
http://localhost:5173
```

The API runs at:

```text
http://localhost:3000
```

## Local Setup Without Docker

If PostgreSQL is already installed on your machine, update `DATABASE_URL` in `.env` with your local database connection string, then run:

```powershell
npm run prisma:migrate
npm run dev
```

## Important Railway Database Note

For local development, do not use this Railway internal host:

```text
postgres.railway.internal
```

That host only works from inside Railway. For local development, use either:

- a local PostgreSQL database, or
- Railway's public TCP proxy database URL

For the deployed Railway app, use Railway's internal reference variable:

```env
DATABASE_URL=${{Postgres.DATABASE_URL}}
```

## Available Scripts

```powershell
npm run dev
```

Starts the backend and frontend development servers.

```powershell
npm run build
```

Builds the React frontend and TypeScript backend.

```powershell
npm start
```

Runs the production server from `dist/server/index.js`.

```powershell
npm run prisma:migrate
```

Runs Prisma migrations in local development.

```powershell
npm run railway:migrate
```

Runs production migrations on Railway.

## REST API Summary

Authentication:

- `POST /api/auth/signup`
- `POST /api/auth/login`
- `GET /api/auth/me`

Dashboard:

- `GET /api/dashboard`

Users:

- `GET /api/users`

Projects:

- `GET /api/projects`
- `POST /api/projects`
- `GET /api/projects/:projectId`
- `PATCH /api/projects/:projectId`
- `DELETE /api/projects/:projectId`

Project Members:

- `POST /api/projects/:projectId/members`
- `PATCH /api/projects/:projectId/members/:memberId`
- `DELETE /api/projects/:projectId/members/:memberId`

Tasks:

- `GET /api/projects/:projectId/tasks`
- `POST /api/projects/:projectId/tasks`
- `PATCH /api/tasks/:taskId`
- `DELETE /api/tasks/:taskId`

## Railway Deployment

1. Push this project to GitHub.

2. Go to Railway and create a new project:

   ```text
   New Project -> Deploy from GitHub repo
   ```

3. Select this repository.

4. Add PostgreSQL:

   ```text
   + New -> Database -> PostgreSQL
   ```

5. Open your web app service variables and add:

   ```env
   DATABASE_URL=${{Postgres.DATABASE_URL}}
   JWT_SECRET=your-long-random-secret
   NODE_ENV=production
   ```

   Do not manually set `PORT`. Railway provides it automatically.

6. Deploy the app.

Railway will use `railway.toml`:

```toml
[build]
builder = "NIXPACKS"
buildCommand = "npm run build"

[deploy]
startCommand = "npm run railway:migrate && npm start"
restartPolicyType = "ON_FAILURE"
restartPolicyMaxRetries = 3
```

7. Generate a public URL:

   ```text
   Web service -> Settings/Networking -> Generate Domain
   ```

## Production Behavior

In production:

- Railway builds the frontend into `dist/client`
- Railway builds the backend into `dist/server`
- Express serves the React app
- API routes are available under `/api`
- Prisma migrations run before the server starts

## First Use

1. Open the app.
2. Sign up as an Admin user.
3. Create a project.
4. Add Member users to the project.
5. Create and assign tasks.
6. Login as a Member to update assigned task status.
