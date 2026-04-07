# Nexus_DMS

Refactored workspace for local development and team testing.

## Quick Start

1. Copy secret template:
   - `copy key.env.example key.env`
2. Fill real values in `key.env`:
   - `CLAUDE_API_KEY`
   - `GEMINI_API_KEY`
   - `SECRET_KEY`
3. Start services:
   - `docker compose up --build`

## Cleanup Cache/Build Artifacts

Run this script before packaging or pushing:

- `powershell -ExecutionPolicy Bypass -File .\scripts\cleanup.ps1`

Preview only:

- `powershell -ExecutionPolicy Bypass -File .\scripts\cleanup.ps1 -DryRun`

## Notes

- `key.env` is intentionally ignored by Git.
- `docker-compose.yml` loads secrets from `key.env` via `env_file`.
- **Auth:** `GET /documents/`, `GET /documents/{id}/download`, and most other data endpoints require a Bearer token. `POST /logout` acknowledges logout (JWT is not revoked server-side; discard the token in the client).
- **AI:** Set `AI_PROVIDER` to `auto` (default), `claude`, or `gemini`. With `auto`, Claude is used when `CLAUDE_API_KEY` is set, otherwise Gemini when `GEMINI_API_KEY` is set.
