# Contributing

Thanks for helping make Jellyposter better!

## Run it locally

No build step and no dependencies (Node.js 18+):

```bash
JELLYFIN_URL=http://localhost:8096 JELLYFIN_API_KEY=your-key node server.js
```

Then open http://localhost:3000.

## Project layout

| Path | What it does |
|---|---|
| `server.js` | HTTP server, Jellyfin API calls, image proxy |
| `public/` | The poster page (plain HTML, CSS and JavaScript) |
| `Dockerfile`, `docker-compose.yml` | Container setup |
| `.github/workflows/docker.yml` | Publishes the image to GHCR |

## Guidelines

- Keep it dependency-free where possible.
- Never expose the Jellyfin API key to the browser.
- New settings need an entry in `.env.example`, `docker-compose.yml` and the README table.
- Open an issue first for bigger features so we can agree on the approach.

## Pull requests

1. Fork the repo and create a branch.
2. Make your change and test it against a real Jellyfin server if you can.
3. Open a pull request describing what changed and why. Screenshots help for UI changes.
