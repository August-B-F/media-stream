# media-stream

A self hosted media streamer. Browse posters, pick something, it plays in the browser. A small Jellyfin. In progress.

Two halves. Metadata, the posters and titles and descriptions, comes from TMDB with a key or a small built in list without one. Video comes from a source, a bit of code that turns a title into a playable file or url. Because the source is its own piece, swapping where video comes from is a hundred lines and nothing else changes. Two ship with it, a scanner for a folder of your own files and a handful of public domain Blender movies off the Internet Archive, so it plays real content the moment you start it.

The server is plain Node with nothing installed, no framework. Play links are HMAC signed and expire, and both local files and remote urls are served with range requests so seeking works without pulling the whole file. The web app is React.

## Run it

    cd server && node src/index.mjs
    cd web && npm install && npm run dev

Point it at your own files with MEDIA_DIR=/srv/media.

## Status

In progress. The server, signed links, seeking, the folder scanner, the Blender movies and TMDB browse all work. No transcoding yet, so it plays the file as it is. One user, one token, no accounts.
