import React, { useEffect, useRef, useState } from "react";

const BACKEND = process.env.REACT_APP_BACKEND_URL;

function loadYT() {
  return new Promise((resolve) => {
    if (window.YT?.Player) { resolve(window.YT); return; }
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { prev?.(); resolve(window.YT); };
    if (!document.getElementById("yt-iframe-api")) {
      const s = document.createElement("script");
      s.id = "yt-iframe-api"; s.src = "https://www.youtube.com/iframe_api";
      document.head.appendChild(s);
    }
  });
}

function YouTube({ id, onPlaying }) {
  const host = useRef(null);
  useEffect(() => {
    let player, dead = false;
    loadYT().then((YT) => {
      if (dead) return;
      player = new YT.Player(host.current, {
        videoId: id, width: "100%", height: "100%", playerVars: { rel: 0, modestbranding: 1, playsinline: 1 },
        events: { onStateChange: (e) => onPlaying(e.data === 1) },
      });
    });
    return () => { dead = true; onPlaying(false); try { player?.destroy(); } catch (_) { /* gone */ } };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="absolute inset-0"><div ref={host} className="w-full h-full" /></div>;
}

// Plays the part's video and reports the seconds actually watched (or read, when there is no video yet).
export function LessonVideo({ video, onSeconds }) {
  const [playing, setPlaying] = useState(!video);
  useEffect(() => { setPlaying(!video); }, [video]);
  useEffect(() => {
    if (!playing) return undefined;
    const t = setInterval(() => { if (!document.hidden) onSeconds(); }, 1000);
    return () => clearInterval(t);
  }, [playing, onSeconds]);

  return (
    <div className="relative rounded-3xl overflow-hidden border border-white/10 bg-black aspect-video" data-testid="academy-video-box">
      {!video && <div className="absolute inset-0 grid place-items-center text-center px-6 text-sm text-slate-400" data-testid="academy-video-soon">The video for this part is being added.<br />Read the notes below for now.</div>}
      {video?.kind === "upload" && (
        <video data-testid="academy-video" className="absolute inset-0 w-full h-full" src={`${BACKEND}${video.url}`} controls playsInline preload="metadata"
          controlsList="nodownload" onContextMenu={(e) => e.preventDefault()}
          onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} onWaiting={() => setPlaying(false)} onPlaying={() => setPlaying(true)} />
      )}
      {video?.kind === "youtube" && <YouTube id={video.youtubeId} onPlaying={setPlaying} />}
    </div>
  );
}
