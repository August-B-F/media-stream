// The Source interface.
//
// A Source is the only thing in the system that knows where actual bytes come from. Metadata
// (browse, posters, cast, episodes) is fully decoupled from it: the metadata layer produces
// catalog *items*, and a Source turns an item into playable *streams*. This is the seam that
// makes the platform source-agnostic — add a provider by implementing this shape, register it,
// and it shows up in browse and playback with no other change.
//
// A Source implements:
//
//   name: string
//     Stable identifier, used in stream ids and logs.
//
//   async items({ kind, type, page }) -> Item[]
//     Catalog rows this source can contribute to browse. May return [] for sources that only
//     resolve streams for items discovered elsewhere (e.g. a source that plays your own files
//     but relies on TMDB for browse). Item shape matches the metadata normalizer:
//       { id, provider, type, title, year, rating?, poster?, backdrop?, overview? }
//
//   async find(item) -> Stream[]
//     Given a catalog item, return the concrete streams this source can play for it, best first.
//     Return [] when this source has nothing for the item. Stream shape:
//       {
//         id:    string,                 // stable within this source
//         label: string,                 // shown in the source picker, e.g. "1080p · local file"
//         quality?: string,              // "1080p" | "720p" | ...
//         kind:  'file' | 'url',         // how playback resolves it
//         file?: string,                 // absolute path        (kind === 'file')
//         url?:  string,                 // http(s) URL          (kind === 'url')
//         mime:  string,                 // container MIME
//         size?: number,                 // bytes, when known
//       }
//
// The play endpoint signs the resolved stream's {kind, file|url, mime} into a short-lived URL,
// then serves it: a local file is range-read from disk; a remote url is range-proxied. Neither
// path assumes anything about which Source produced the stream.
//
// This file is documentation-as-code; the concrete implementations live alongside it
// (localLibrary.mjs, publicDomain.mjs) and are wired together by registry.mjs.

export {};
