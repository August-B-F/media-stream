import React, { useEffect, useRef } from 'react';
import Hls from 'hls.js';

// Player: native <video> for progressive MP4/WebM (and Safari HLS), hls.js for HLS everywhere
// else. The server hands us a signed, range-served URL, so seeking works over plain <video>
// without any custom byte plumbing on the client.
export default function Player({ src, mime, poster, onProgress }) {
  const ref = useRef(null);

  useEffect(() => {
    const video = ref.current;
    if (!video || !src) return;
    const isHls = mime === 'application/vnd.apple.mpegurl' || src.includes('.m3u8');
    let hls;
    if (isHls && !video.canPlayType('application/vnd.apple.mpegurl') && Hls.isSupported()) {
      hls = new Hls({ enableWorker: true });
      hls.loadSource(src);
      hls.attachMedia(video);
    } else {
      video.src = src;
    }
    return () => { if (hls) hls.destroy(); };
  }, [src, mime]);

  // Report playback position periodically so the server can persist resume points.
  useEffect(() => {
    const video = ref.current;
    if (!video || !onProgress) return;
    const t = setInterval(() => {
      if (video.currentTime > 0 && video.duration) {
        onProgress({ position: video.currentTime, duration: video.duration });
      }
    }, 10000);
    return () => clearInterval(t);
  }, [onProgress]);

  return <video ref={ref} controls autoPlay poster={poster} playsInline />;
}
