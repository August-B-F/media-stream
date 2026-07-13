# media-stream

media-stream is a self hosted media streamer, a bit like a small Jellyfin. It shows a browse page with posters, you pick something, and it plays in the browser. This project is in progress.

The way it is built, the metadata and the video are kept separate. The posters and titles and descriptions come from TMDB if you give it a key, or from a small built in list if you do not. The actual video comes from a source, which is just a small piece of code that turns a title into a playable file or url. Because the source is its own thing, you can change where the video comes from without touching the rest. It ships with two of them, a scanner for a folder of your own files, and a handful of public domain Blender movies off the Internet Archive, so it plays something the moment you start it with nothing to set up.

The server is plain Node with nothing installed on top of it. It signs the play links so they expire after a while, and it serves both local files and remote urls with range requests, which is what lets the video seek without downloading the whole file first. The frontend is React.

## running it

Start the server with node src/index.mjs, then the web app with npm install and npm run dev in the web folder. Point it at your own files by setting MEDIA_DIR to a folder of videos.

## where it is at

The browsing, the signed play links, the seeking, the folder scanner and the Blender movies all work. There is no transcoding yet, so it plays the file as it already is. It is single user for now, with one shared token and no accounts.
