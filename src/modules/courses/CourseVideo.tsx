import { useEffect, useRef, useState } from 'react';
import { t } from '@/i18n';
import { useAuthStore } from '@/store/useAuthStore';
import { secondaryClass } from './courseStyles';
import { secureMediaUrl, youtubeId } from './video';

interface YouTubePlayer {
  getCurrentTime(): number;
  getDuration(): number;
  getPlayerState(): number;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  playVideo(): void;
  destroy(): void;
}
interface YouTubeAPI {
  Player: new (
    element: HTMLElement,
    options: {
      videoId: string;
      width: string;
      height: string;
      playerVars: Record<string, string | number>;
      events: {
        onReady: (event: { target: YouTubePlayer }) => void;
        onStateChange: (event: { data: number; target: YouTubePlayer }) => void;
        onError: () => void;
      };
    },
  ) => YouTubePlayer;
}
declare global {
  interface Window {
    YT?: YouTubeAPI;
    onYouTubeIframeAPIReady?: () => void;
  }
}
let youtubeReady: Promise<YouTubeAPI> | null = null;
function loadYouTube(): Promise<YouTubeAPI> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!youtubeReady)
    youtubeReady = new Promise<YouTubeAPI>((resolve, reject) => {
      const previous = window.onYouTubeIframeAPIReady;
      const timeout = setTimeout(() => {
        youtubeReady = null;
        reject(new Error('YouTube unavailable'));
      }, 15_000);
      window.onYouTubeIframeAPIReady = () => {
        previous?.();
        clearTimeout(timeout);
        if (window.YT) resolve(window.YT);
      };
      let script = document.querySelector<HTMLScriptElement>('script[data-anordesk-youtube]');
      if (!script) {
        script = document.createElement('script');
        script.src = 'https://www.youtube.com/iframe_api';
        script.dataset.anordeskYoutube = 'true';
        document.head.appendChild(script);
      }
      script.onerror = () => {
        clearTimeout(timeout);
        youtubeReady = null;
        script?.remove();
        reject(new Error('YouTube unavailable'));
      };
    });
  return youtubeReady;
}

interface Props {
  url: string;
  title: string;
  start: number;
  autoplay: boolean;
  protect?: boolean;
  onSample: (position: number, duration: number, complete?: boolean, immediate?: boolean) => Promise<void>;
  onEnded: () => void;
}

function Watermark() {
  const user = useAuthStore((state) => state.user);
  const [stamp, setStamp] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setStamp(new Date()), 15_000);
    return () => clearInterval(timer);
  }, []);
  if (!user) return null;
  const time = `${String(stamp.getHours()).padStart(2, '0')}:${String(stamp.getMinutes()).padStart(2, '0')}`;
  return (
    <p aria-hidden className="video-watermark pointer-events-none absolute left-2 top-2 z-10 select-none whitespace-nowrap text-[11px] font-medium text-white/30 mix-blend-overlay">
      {user.name} · {String(user.id).slice(0, 8)} · {stamp.getFullYear()}-{String(stamp.getMonth() + 1).padStart(2, '0')}-{String(stamp.getDate()).padStart(2, '0')} {time}
    </p>
  );
}

export default function CourseVideo({ url, title, start, autoplay, protect = false, onSample, onEnded }: Props) {
  const youtube = youtubeId(url);
  const safe = secureMediaUrl(url);
  const host = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const callbacks = useRef({ onSample, onEnded });
  useEffect(() => {
    callbacks.current = { onSample, onEnded };
  }, [onSample, onEnded]);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [ready, setReady] = useState(false);
  const ytPlayer = useRef<YouTubePlayer | null>(null);
  useEffect(() => {
    if (!protect) return;
    const pauseAll = () => {
      const element = video.current;
      if (element && !element.paused) element.pause();
      try {
        ytPlayer.current?.pauseVideo();
      } catch {
        /* The embed may already be detached. */
      }
    };
    const onVisibility = () => {
      if (document.hidden) pauseAll();
    };
    window.addEventListener('blur', pauseAll);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('blur', pauseAll);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [protect]);
  useEffect(() => {
    if (!youtube || !host.current) return;
    let active = true;
    let player: YouTubePlayer | null = null;
    let timer: ReturnType<typeof setInterval> | null = null;
    setError(false);
    setReady(false);
    const container = document.createElement('div');
    host.current.appendChild(container);
    void loadYouTube()
      .then((api) => {
        if (!active) return;
        player = new api.Player(container, {
          videoId: youtube,
          width: '100%',
          height: '100%',
          playerVars: {
            playsinline: 1,
            rel: 0,
            origin: window.location.origin,
            start: Math.floor(start),
            autoplay: autoplay ? 1 : 0,
            ...(protect ? { fs: 0, iv_load_policy: 3 } : {}),
          },
          events: {
            onReady: ({ target }) => {
              if (!active) return;
              ytPlayer.current = target;
              setReady(true);
              if (start) target.seekTo(start, true);
              void callbacks.current.onSample(start, target.getDuration());
            },
            onStateChange: ({ data, target }) => {
              if (!active) return;
              if (data === 0) {
                void callbacks.current
                  .onSample(target.getDuration(), target.getDuration(), true, true)
                  .then(() => {
                    if (active) callbacks.current.onEnded();
                  });
              } else if (data === 2)
                void callbacks.current.onSample(target.getCurrentTime(), target.getDuration(), false, true);
            },
            onError: () => {
              if (active) setError(true);
            },
          },
        });
        timer = setInterval(() => {
          if (player?.getPlayerState?.() === 1)
            void callbacks.current.onSample(player.getCurrentTime(), player.getDuration());
        }, 3000);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
      if (ytPlayer.current === player) ytPlayer.current = null;
      if (timer) clearInterval(timer);
      if (player) {
        try {
          void callbacks.current.onSample(player.getCurrentTime(), player.getDuration(), false, true);
          player.destroy();
        } catch {
          /* The embed may already be removed. */
        }
      }
      container.remove();
    };
  }, [youtube, start, autoplay, attempt, protect]);
  const sampleVideo = (complete = false, immediate = false) => {
    const element = video.current;
    if (element && Number.isFinite(element.duration))
      void onSample(element.currentTime, element.duration, complete, immediate);
  };
  return (
    <div>
      <div className="relative aspect-video overflow-hidden rounded-2xl border border-white/10 bg-black">
        {youtube ? (
          <>
            <div ref={host} className="h-full w-full [&_iframe]:h-full [&_iframe]:w-full" />
            {!ready && !error && (
              <p
                role="status"
                className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-zinc-500"
              >
                {t('course.loadingVideo')}
              </p>
            )}
          </>
        ) : (
          safe && (
            <video
              ref={(element) => {
                video.current = element;
                if (element) {
                  element.disableRemotePlayback = true;
                  element.onenterpictureinpicture = () => {
                    element.pause();
                    void document.exitPictureInPicture?.().catch(() => {});
                  };
                }
              }}
              src={safe}
              title={title}
              controls
              playsInline
              autoPlay={autoplay}
              preload="metadata"
              controlsList={protect ? 'nodownload noremoteplayback' : undefined}
              disablePictureInPicture={protect}
              className="h-full w-full"
              onContextMenu={(event) => {
                if (protect) event.preventDefault();
              }}
              onLoadedMetadata={() => {
                if (video.current) {
                  video.current.currentTime = Math.min(start, video.current.duration);
                  sampleVideo();
                }
              }}
              onTimeUpdate={() => sampleVideo()}
              onPause={() => sampleVideo(false, true)}
              onSeeked={() => sampleVideo(false, true)}
              onEnded={() => {
                const element = video.current;
                if (element && Number.isFinite(element.duration)) {
                  void onSample(element.duration, element.duration, true, true).then(() => {
                    if (mounted.current) onEnded();
                  });
                }
              }}
              onError={() => setError(true)}
            />
          )
        )}
        {(error || !safe) && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#101013] p-4 text-center">
            <p role="status" className="max-w-md text-sm leading-6 text-zinc-300">
              {t('course.videoError')}
            </p>
            {youtube && (
              <button
                type="button"
                className={secondaryClass}
                onClick={() => {
                  setError(false);
                  setAttempt((value) => value + 1);
                }}
              >
                {t('Retry')}
              </button>
            )}
          </div>
        )}
        {protect && !error && <Watermark />}
      </div>
      {protect && (
        <p className="mt-2 text-[11px] leading-5 text-zinc-600">{t('course.watermarkNotice')}</p>
      )}
    </div>
  );
}
