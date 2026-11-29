# RentMate

RentMate is a room-listing and booking application backed by MySQL.

## Project layout

- `src/` — Node.js server and API
- `public/` — browser application
- `database/` — MySQL schema
- `compose.yaml` and `Dockerfile` — container setup

## Run with Docker Compose

1. Copy `.env.example` to `.env` and set unique database and administrator passwords.
2. Start the application and database:

   ```powershell
   Copy-Item .env.example .env
   docker compose up --build -d
   ```

3. Open [http://localhost:5181](http://localhost:5181). Use the administrator email and password from `.env`, or register a student account.

The database is retained in the `rentmate-db` Docker volume. RentMate uses port `5181` inside the app container and by default on your computer. If host port 5181 is already occupied, change `APP_PORT` in `.env`; the app's internal port remains 5181.

To view the Docker database in phpMyAdmin, open [http://localhost:8081](http://localhost:8081) or use the phpMyAdmin container's **Open in browser** link in Docker Desktop. Log in with the `DB_USER` and `DB_PASSWORD` values from `.env`. The Docker MySQL port `3307` is for database clients, not web browsers. The phpMyAdmin web port is bound to this computer only.

## Run locally with XAMPP

1. Start MySQL in the XAMPP Control Panel.
2. Install dependencies from the project root:

   ```sh
   npm install
   ```

3. Set administrator credentials and start the app. In PowerShell:

   ```powershell
   $env:ADMIN_EMAIL = "admin@example.com"
   $env:ADMIN_PASSWORD = "choose-a-unique-password-of-at-least-8-characters"
   npm start
   ```

RentMate connects to MySQL at `127.0.0.1:3306` using `root` with an empty password by default. Set `DB_HOST`, `DB_PORT`, `DB_USER`, or `DB_PASSWORD` if your MySQL settings differ. The app listens on port `5181` by default; set `PORT` to use another local port.

The database schema is created automatically. New installs start without sample room listings; an administrator can add real listings after logging in.
