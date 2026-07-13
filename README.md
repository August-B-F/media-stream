# media-server

A self-hosted media streaming platform. It browses catalog metadata, resolves a title to a
concrete playable stream through a pluggable source layer, and serves that stream with an
HTTP-range-aware proxy so a browser `<video>` element can seek without downloading the whole
file. The server has no runtime dependencies (Node built-ins only); the client is a React
single-page app.

The design separates two concerns that are usually tangled together:

- **Metadata** — what a title *is* (poster, overview, cast, episode list). Comes from TMDB when a
  key is configured, and from the bundled catalog otherwise.
- **Sources** — where the actual bytes *are*. A `Source` turns a metadata item into playable
  streams. This is the only part of the system that knows about storage or origin, and it is
  designed to be swapped or extended without touching browse, detail, or playback.

Two sources ship in the box: a scanner for your own local media library, and a curated
public-domain catalog (Creative Commons Blender open movies hosted on the Internet Archive) so
the platform streams real content end-to-end with no key and nothing to configure.

## Contents

- [Architecture](#architecture)
- [The Source interface](#the-source-interface)
- [Request flow](#request-flow)
- [Running it](#running-it)
- [Configuration](#configuration)
- [API](#api)
- [Project layout](#project-layout)
- [Testing](#testing)
- [Status and limitations](#status-and-limitations)
- [Provenance](#provenance)
- [License](#license)

## Architecture

```mermaid
flowchart TD
  subgraph Client["Web client (React SPA)"]
    UI[Browse / Detail / Search]
    PL["Player (native video + hls.js)"]
  end

  subgraph Server["media-server (zero-dependency Node)"]
    R{{HTTP router}}
    META[Metadata layer]
    REG[Source registry]
    SIGN[HMAC URL signing]
    PROXY[Range-aware playback]
    STORE[(JSON store:\nprogress + library)]
  end

  subgraph Sources["Source layer (pluggable)"]
    LOCAL[Local library scanner]
    PD[Public-domain catalog]
  end

  TMDB[(TMDB API\nbrowse/meta only, optional)]
  DISK[(Local media files)]
  IA[(Internet Archive)]

  UI -->|/api/catalog /api/meta| R
  PL -->|signed /api/play| R
  R --> META
  R --> REG
  R --> STORE
  R --> SIGN
  META -.->|when key set| TMDB
  REG --> LOCAL
  REG --> PD
  LOCAL --> DISK
  PD --> IA
  R -->|resolve stream| PROXY
  PROXY -->|kind=file| DISK
  PROXY -->|kind=url| IA
```

Component responsibilities:

| Component | File | Responsibility |
|---|---|---|
| HTTP router | `server/src/index.mjs` | Routes, wires layers, serves the built SPA |
| Metadata (TMDB) | `server/src/metadata/tmdb.mjs` | Browse rows + per-title detail; cached; images proxied and signed. Never resolves playback |
| Source registry | `server/src/sources/registry.mjs` | Aggregates sources for browse and stream resolution |
| Local library | `server/src/sources/localLibrary.mjs` | Recursively scans `MEDIA_DIR`, parses filenames, matches items to files |
| Public-domain | `server/src/sources/publicDomain.mjs` | Curated Internet Archive open-movie catalog |
| URL signing | `server/src/lib/sign.mjs` | HMAC-signed, expiring refs so play/image URLs need no auth header |
| Playback | `server/src/stream/proxy.mjs` | Range serving for local files and remote URLs |
| Store | `server/src/store/store.mjs` | Single-user watch progress + library, atomic JSON writes |

The server is a single process with no external services required. TMDB is optional; the two
sources are independent and failure-isolated.

## The Source interface

A `Source` is the seam that makes the platform source-agnostic. It is documented as code in
[`server/src/sources/source.mjs`](server/src/sources/source.mjs) and implemented by
`localLibrary.mjs` and `publicDomain.mjs`. A source implements two methods:

```js
// Catalog rows this source contributes to browse (may be empty).
async items({ kind, type, page }) -> Item[]

// Given a metadata item, return the concrete streams this source can play, best first ([] if none).
async find(item) -> Stream[]
```

A `Stream` is either a local file or a remote URL, under one shape:

```js
{
  id:      'local:9f2a…',                 // stable within the source
  label:   '1080p · local file · Sintel.2010.mkv',
  quality: '1080p',
  kind:    'file' | 'url',
  file:    '/srv/media/Sintel.2010.mkv',  // when kind === 'file'
  url:     'https://…/sintel.mp4',        // when kind === 'url'
  mime:    'video/x-matroska',
  size:    1198372864                     // bytes, when known
}
```

The playback endpoint signs the resolved stream's `{ kind, file | url, mime }` into a
short-lived URL and serves it: a `file` is range-read off disk, a `url` is range-proxied to its
origin. Nothing downstream of `find` assumes anything about which source produced the stream, so
adding a provider is: implement the two methods, register the module in `registry.mjs`, done.

Because metadata and sources are decoupled, a title can have rich browse data and still have no
playable source. The detail page renders that state honestly ("No source available") rather than
presenting a dead play button.

## Request flow

1. **Browse** — the client requests `/api/catalog?kind=trending&type=movie`. The server returns
   local-library and public-domain items merged with TMDB rows (when a key is set).
2. **Detail** — `/api/meta?id=…` returns the poster, overview, cast, and (for series) the episode
   list. Images are signed `/api/img` URLs, so the client never holds the TMDB key.
3. **Resolve** — `/api/streams?id=…&title=…&year=…` runs every source's `find` and returns the
   union of playable streams, each with a signed `/api/play` URL.
4. **Play** — the `<video>` element loads the signed `/api/play` URL. The server verifies the
   signature, then range-serves the file or proxies the origin, relaying `Content-Range` /
   `Accept-Ranges` so seeking works.

Signed URLs carry an HMAC tag and an expiry (`server/src/lib/sign.mjs`). A leaked play or image
URL stops working after its window instead of being a permanent open proxy, and neither route
needs an `Authorization` header — which a `<video>` or `<img>` element cannot send.

## Running it

Requirements: Node.js 20+. The server itself installs nothing; only the web client has
dependencies (React, Vite, hls.js).

```sh
# 1. Start the server (streams the bundled public-domain catalog immediately)
cd server
node src/index.mjs
# -> media-server on http://localhost:3000
#   sources: local, public-domain

# 2. In another terminal, run the web client in dev mode (proxies /api to :3000)
cd web
npm install
npm run dev
# -> http://localhost:5173
```

For a single-origin deployment, build the client and let the server host it:

```sh
cd web && npm install && npm run build   # emits web/dist
cd ../server && node src/index.mjs        # serves web/dist at /
open http://localhost:3000
```

Add your own library by pointing `MEDIA_DIR` at a folder of video files:

```sh
MEDIA_DIR=/srv/media node server/src/index.mjs
```

Files are scanned recursively and parsed for title / year / `SxxExx`
(`Sintel.2010.1080p.mkv`, `Show.S02E05.720p.mkv`). Add a TMDB key to enrich browse with posters
and metadata; it is used for browse and detail only.

## Configuration

All configuration is environment-driven with working defaults. See `.env.example`.

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `3000` | HTTP port |
| `AUTH_TOKEN` | random per boot (logged) | Bearer token for the writable API; keys the URL-signing HMAC |
| `MEDIA_DIR` | `server/media` | Directory scanned for local media |
| `DATA_DIR` | `server/data` | Watch progress, library, cached posters |
| `TMDB_KEY` | unset | Optional TMDB browse/metadata. Not used for source discovery |

`.env` and `node_modules` are gitignored.

## API

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/api/health` | — | Liveness + enabled sources |
| GET | `/api/catalog?kind&type` | — | Browse rows |
| GET | `/api/search?q` | — | Title search |
| GET | `/api/meta?id&season` | — | Per-title detail |
| GET | `/api/streams?id&type&title&year&season&episode` | — | Resolve playable streams |
| GET | `/api/play?p&t` | signed | Range-served stream (file or proxied URL) |
| GET | `/api/img?p&t` | signed | Disk-cached, signed image proxy |
| GET / PUT / DELETE | `/api/progress` | GET open, writes token | Watch progress |
| GET / POST / DELETE | `/api/library` | GET open, writes token | Library (watchlist) |

## Project layout

```
media-server/
├── server/                     zero-dependency Node backend
│   ├── src/
│   │   ├── index.mjs           HTTP router + wiring
│   │   ├── config.mjs          env-driven config
│   │   ├── lib/                sign, range, title parsing, http helpers
│   │   ├── metadata/tmdb.mjs   TMDB browse/meta (optional)
│   │   ├── sources/            Source interface + registry + implementations
│   │   ├── stream/proxy.mjs    range serving (file + url)
│   │   └── store/store.mjs     progress + library persistence
│   └── test/lib.test.mjs       node:test unit tests
└── web/                        React single-page client (Vite)
    └── src/
        ├── api.js              API client
        ├── App.jsx             routes + theme
        ├── components/         Nav, Row, PosterCard, Player
        └── pages/              Home, Detail, Search, Watch
```

## Testing

The pure helpers — URL signing/expiry, range parsing, filename parsing, title normalization —
have unit tests under `server/test`:

```sh
cd server && node --test
```

These cover the logic most likely to break silently (signature verification, range math, release
parsing). The network-facing paths (TMDB, the proxy, archive.org) are not covered by automated
tests and are exercised manually.

## Status and limitations

This is a working consolidation of a larger personal project, not a finished product. What runs
and what does not:

**Implemented and working**
- Zero-dependency Node server: routing, config, static SPA hosting.
- HMAC-signed, expiring play/image URLs (unit-tested).
- Range-aware playback for local files (`fs` range reads) and remote URLs (range-proxied).
- Local library scanner: recursive walk, filename parsing, lazy re-scan, cross-provider matching.
- Public-domain source: four Blender open movies, streamed from the Internet Archive.
- Optional TMDB browse/detail with in-memory TTL cache and a signed image proxy.
- Single-user watch progress and library, persisted with atomic writes and a `.bak` fallback.
- React client: browse rows, search, detail with a source picker, a native/hls.js player, and a
  persisted light/dark + accent theme.

**Stubbed (explicit extension points, not fake code paths)**
- `publicDomain.searchIA` — live Internet Archive search. The curated catalog is real and plays;
  querying archive.org's `advancedsearch` API and mapping arbitrary results to streams is not
  implemented and returns nothing, so search degrades cleanly to the curated set plus TMDB.

**Not implemented in this cut**
- No transcoding or server-side HLS segmentation. Playback is progressive (MP4/WebM) or a
  passthrough of whatever container the source serves. `hls.js` is wired on the client so an HLS
  source would play, but the server produces no HLS.
- Cross-provider matching (TMDB item -> local file) is a filename heuristic on normalized title
  plus optional year/`SxxExx`. It can mismatch or miss; there is no content fingerprinting.
- Authentication is a single shared bearer token (single-user). There are no user accounts or
  sessions.
- Download-ahead / on-disk staging and an offline mode existed in the original and are not ported
  here; playback proxies live each time.
- Subtitle handling is not included in this cut.
- End-to-end playback of the bundled catalog requires network access to `archive.org`. The four
  bundled URLs were confirmed against the Internet Archive metadata API at authoring time; if the
  Archive relocates a file, that entry needs updating.

**Heritage.** The original was a multi-service cluster and a separate React SPA. This repository
consolidates the parts worth keeping — the decoupled metadata/source split, range playback, TMDB
browse, the signed-URL scheme, the client and player — into one server and one client, and
replaces the original content-acquisition layer with the legal, source-agnostic `Source`
interface described above.

## Provenance

The bundled films are Blender Foundation open movies under Creative Commons Attribution licenses
(`CC BY 2.5` / `CC BY 3.0`), hosted on the Internet Archive:

- *Big Buck Bunny* (2008) — CC BY 3.0
- *Sintel* (2010) — CC BY 3.0
- *Tears of Steel* (2012) — CC BY 3.0
- *Elephants Dream* (2006) — CC BY 2.5

They are used here as a demonstration catalog. Attribution belongs to the Blender Foundation and
the respective project teams.

## License

MIT. See [LICENSE](LICENSE).
