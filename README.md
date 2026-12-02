# Talevya

Learn hard ideas through stories: text, voice and animated scenes, from a topic or a scanned book page.

React + TypeScript · Django REST Framework · PostgreSQL · Docker · pytest

## Run
1. Copy `.env.example` to `.env` and change the secret key and database password.
2. `docker compose up --build`
3. Open http://localhost:8080

With `AI_PROVIDER=fake` the app shows free sample content and scanning returns a sample page.

## Use real AI
In `.env` set `AI_PROVIDER=openai` and `OPENAI_API_KEY`, then run `docker compose up -d`. Requests are billed to your key.
`OPENAI_MODEL` changes the model; it must support images and structured output. `OPENAI_BASE_URL` points to another
service, which must support the OpenAI Responses API. For any other provider, add a class in `backend/ai/providers.py`.

When real AI is on, topics, questions and scanned pictures are sent to that provider. Talevya stores the scanned text
but not the picture.

## Test
- Backend: `docker compose run --rm --build test` (PostgreSQL included)
- Frontend: `cd frontend`, `npm ci`, then `npm test`, `npm run lint`, `npm run typecheck`
- CI (`.github/workflows/ci.yml`) runs all of these and the Docker stack, always with fake AI

## Notes
- Voice uses the browser's speech features; voice input works best in Chrome or Edge, with typing as a fallback.
- The camera works on `localhost` or HTTPS only.
- For HTTPS, set `COOKIE_SECURE=1` and add your address to `DJANGO_ALLOWED_HOSTS` and `CSRF_TRUSTED_ORIGINS`.
- Rate limits are kept in memory, so the backend runs one process with threads.

## Test on a phone
Phones allow the microphone and live camera only over HTTPS. On a network you trust, in PowerShell:
1. Find this computer's IPv4 address with `ipconfig`.
2. `$env:PHONE_HOST="192.168.1.20"` (your address)
3. `docker compose -f docker-compose.yml -f docker-compose.phone.yml up -d`
4. On the phone, open `https://192.168.1.20:8443` and accept the warning about the private certificate. Windows may
   ask to allow the connection through its firewall.

Anyone on that network can reach the app while this runs. Turn it off with
`docker compose -f docker-compose.yml -f docker-compose.phone.yml rm -sf phone`, then `docker compose up -d`.
