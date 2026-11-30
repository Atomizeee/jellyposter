<p align="center">
  <img src="docs/banner.svg" alt="Jellyposter" width="100%">
</p>
<p align="center">
  <img src="docs/screenshot.png" alt="Jellyposter screenshot" width="420">
</p>
<p align="center">
  <a href="https://github.com/atomizeee/jellyposter/actions/workflows/docker.yml"><img alt="Build" src="https://img.shields.io/github/actions/workflow/status/atomizeee/jellyposter/docker.yml?branch=main&style=flat-square"></a>
  <a href="https://github.com/atomizeee/jellyposter/pkgs/container/jellyposter"><img alt="Docker image" src="https://img.shields.io/badge/ghcr.io-atomizeee%2Fjellyposter-8b7bff?style=flat-square&logo=docker&logoColor=white"></a>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/github/license/atomizeee/jellyposter?style=flat-square"></a>
  <a href="https://github.com/atomizeee/jellyposter/stargazers"><img alt="Stars" src="https://img.shields.io/github/stars/atomizeee/jellyposter?style=flat-square"></a>
</p>

**Jellyposter** is a live poster display for your self-hosted [Jellyfin](https://jellyfin.org) server, inspired by [Posterr](https://github.com/petersem/posterr) for Plex. Put it on a spare tablet, a Raspberry Pi, a TV or a hallway monitor and let your media library show itself off.

## Features

- 🎬 **Now Playing:** when someone starts watching, their poster takes over the screen with a live progress bar and a pause indicator.
- 🆕 **Recently Added:** when nothing is playing, it cycles through the newest movies and shows in your library.
- 📺 Movies, TV episodes (shows the series poster) and music are all supported.
- 🔒 Your API key stays on the server and is never sent to the browser.
- 🪶 No database, no npm dependencies, tiny Docker image (amd64 and arm64, so Raspberry Pi works).
- ⚙️ Everything is configured with a single `.env` file.

## Quick start

You need [Docker](https://docs.docker.com/get-docker/) with Compose.

**1. Get the files**

```bash
git clone https://github.com/atomizeee/jellyposter.git
cd jellyposter
cp .env.example .env
```

**2. Create a Jellyfin API key**

In Jellyfin open **Dashboard → Advanced → API Keys → "+"** and create a key named `Jellyposter`.

**3. Edit `.env`**

```env
JELLYFIN_URL=http://192.168.1.50:8096   # reachable from the container
JELLYFIN_API_KEY=paste-your-key-here
```

**4. Start it**

```bash
docker compose up -d
```

Open **`http://<your-server-ip>:3000`** on any screen. That's it.

> To build the image yourself instead of pulling it: `docker compose up -d --build`

### Compose snippet

Already have a stack? Drop this in:

```yaml
services:
  jellyposter:
    image: ghcr.io/atomizeee/jellyposter:latest
    container_name: jellyposter
    restart: unless-stopped
    ports:
      - "3000:3000"
    environment:
      JELLYFIN_URL: http://jellyfin:8096
      JELLYFIN_API_KEY: your-api-key
```

## Settings

| Variable | Default | Description |
|---|---|---|
| `JELLYFIN_URL` | *required* | Jellyfin base URL as seen from the container |
| `JELLYFIN_API_KEY` | *required* | API key from the Jellyfin dashboard |
| `PORT` | `3000` | Port the poster page is served on |
| `DISPLAY_TITLE` | *empty* | Optional text in the top corner (e.g. "Movie Night") |
| `SLIDE_SECONDS` | `12` | Seconds per poster |
| `POLL_SECONDS` | `5` | How often the page checks for playback changes |
| `RECENT_COUNT` | `20` | How many recently added items to cycle through |
| `RECENT_TYPES` | `Movie,Series` | Jellyfin item types for recently added (e.g. add `MusicAlbum`) |
| `CACHE_SECONDS` | `60` | How long the recently added list is cached |
| `SHOW_NOW_PLAYING` | `true` | Set `false` to only show recently added |
| `SHOW_RECENTLY_ADDED` | `true` | Set `false` to only show now playing |
| `HIDE_USERNAMES` | `false` | Hide who is watching |

## Tips

- **Kiosk mode:** run Chrome with `--kiosk http://server:3000`, or press F11. Works great on a Raspberry Pi.
- **Same Docker network as Jellyfin:** put both containers on one network and use `JELLYFIN_URL=http://jellyfin:8096`.
- **Reverse proxy:** it's a plain HTTP app, so it works behind Nginx Proxy Manager, Caddy or Traefik. It has no login, so keep it on your LAN or protect it at the proxy.
- **Nothing showing?** Run `docker compose logs jellyposter`. On start it prints whether it could reach Jellyfin.

## How it works

```
Browser ──▶ Jellyposter ──▶ Jellyfin API
   ▲            │            (/Sessions, /Items, /Items/{id}/Images)
   └── posters ─┘
```

The page polls Jellyposter every few seconds. Jellyposter asks Jellyfin who is playing what, caches the recently added list, and proxies poster images so your API key never leaves the server.

## Roadmap

Contributions are very welcome. Ideas:

- [ ] Upcoming releases from Sonarr / Radarr
- [ ] Landscape layout with backdrops
- [ ] Per-library filters
- [ ] Random picks / "on this day"
- [ ] Theme and font options

## Development

No build step and no dependencies (Node.js 18+):

```bash
JELLYFIN_URL=http://localhost:8096 JELLYFIN_API_KEY=xxxx node server.js
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for more.

## Publishing the Docker image

Pushing to `main` runs the included GitHub Action, which builds a multi-arch image and publishes it to `ghcr.io/atomizeee/jellyposter`. After the first run, set the package visibility to **Public** in the repository's package settings so everyone can pull it.

## Credits

Inspired by [Posterr](https://github.com/petersem/posterr) by petersem. Jellyposter is an independent project and is not affiliated with Jellyfin or Posterr.

## License

[MIT](LICENSE) © [atomizeee](https://github.com/atomizeee)
