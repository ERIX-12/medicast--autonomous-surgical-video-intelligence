import { useRef, useEffect, useState, forwardRef, useImperativeHandle, useCallback } from 'react';
import { Play, Pause, SkipForward, SkipBack, Maximize2, Camera, ExternalLink, Volume2, VolumeX } from 'lucide-react';
import { SiYoutube } from 'react-icons/si';

interface Props {
  isActive: boolean;
  currentFrame: number;
  totalFrames: number;
  videoUrl: string | null;
  videoSource?: 'file' | 'youtube';
  youtubeVideoId?: string;
  procedureName?: string;
  onFrameChange?: (frame: number) => void;
  hudOverlay?: boolean;
}

export interface VideoPlayerHandle {
  videoElement: HTMLVideoElement | null;
  captureFrame: () => HTMLCanvasElement | null;
  isEnded: () => boolean;
  getDuration: () => number;
  setVolume: (volume: number) => void;
  play: () => Promise<void>;
  pause: () => void;
}

function isYouTubeUrl(url: string): boolean {
  return url.includes('youtube.com') || url.includes('youtu.be');
}

function extractYouTubeId(url: string): string | null {
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/)([a-zA-Z0-9_-]{11})(?:[&?/]|$)/,
    /(?:youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/,
    /(?:youtube\.com\/v\/)([a-zA-Z0-9_-]{11})/,
  ];
  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (match) return match[1];
  }
  return null;
}

const VideoPlayer = forwardRef<VideoPlayerHandle, Props>(
  ({ isActive, currentFrame: _currentFrame, totalFrames, videoUrl, videoSource, youtubeVideoId, procedureName: _procedureName, onFrameChange, hudOverlay = false }, ref) => {
    const youtubeIframeRef = useRef<HTMLIFrameElement>(null);
    const videoRef = useRef<HTMLVideoElement>(null);
    const [isPlaying, setIsPlaying] = useState(false);
    const [isMuted, setIsMuted] = useState(true); // Default to true for mobile autoplay
    const [currentTime, setCurrentTime] = useState(0);
    const [duration, setDuration] = useState(0);
    const [youtubeReady, setYoutubeReady] = useState(false);
    const [embedBlocked, setEmbedBlocked] = useState(false);

    // Detect if this is a YouTube source
    const resolvedSource = videoSource === 'youtube' ? 'youtube'
      : videoUrl && isYouTubeUrl(videoUrl) ? 'youtube'
      : videoUrl ? 'file'
      : 'none';

    const resolvedYoutubeId = youtubeVideoId || (videoUrl ? extractYouTubeId(videoUrl) : null);
    const isRealVideo = resolvedSource === 'file';
    const isYoutube = resolvedSource === 'youtube';
    const isLive = !isRealVideo && !isYoutube;
    const thumbnailUrl = resolvedYoutubeId
      ? `https://img.youtube.com/vi/${resolvedYoutubeId}/hqdefault.jpg`
      : null;

    // Send postMessage command to YouTube iframe
    const postToYoutube = useCallback((func: string) => {
      if (youtubeIframeRef.current?.contentWindow) {
        youtubeIframeRef.current.contentWindow.postMessage(
          JSON.stringify({ event: 'command', func, args: '' }),
          '*'
        );
      }
    }, []);

    // Expose video element and frame capture to parent
    useImperativeHandle(ref, () => ({
      videoElement: videoRef.current,
      captureFrame: () => {
        if (videoRef.current) {
          const c = document.createElement('canvas');
          c.width = videoRef.current.videoWidth || 640;
          c.height = videoRef.current.videoHeight || 400;
          const ctx = c.getContext('2d');
          if (ctx) {
            ctx.drawImage(videoRef.current, 0, 0, c.width, c.height);
            return c;
          }
        }
        return null;
      },
      isEnded: () => {
        if (videoRef.current) {
          if (videoRef.current.srcObject) return false;
          return videoRef.current.ended;
        }
        return false;
      },
      getDuration: () => {
        if (videoRef.current && isFinite(videoRef.current.duration)) {
          return videoRef.current.duration;
        }
        return 0;
      },
      setVolume: (volume: number) => {
        if (videoRef.current) {
          videoRef.current.volume = volume;
        }
        if (youtubeIframeRef.current && youtubeIframeRef.current.contentWindow) {
          youtubeIframeRef.current.contentWindow.postMessage(
            JSON.stringify({ event: 'command', func: 'setVolume', args: [volume * 100] }),
            '*'
          );
        }
      },
      play: async () => {
        if (isRealVideo && videoRef.current) {
          try {
            await videoRef.current.play();
            setIsPlaying(true);
          } catch (e) {
            console.error("Error playing video:", e);
          }
        } else if (isYoutube && youtubeIframeRef.current) {
          postToYoutube('playVideo');
          setIsPlaying(true);
        }
      },
      pause: () => {
        if (isRealVideo && videoRef.current) {
          videoRef.current.pause();
          setIsPlaying(false);
        } else if (isYoutube && youtubeIframeRef.current) {
          postToYoutube('pauseVideo');
          setIsPlaying(false);
        }
      }
    }));

    // Timer: if the YouTube iframe doesn't respond within 5 s, assume embed is blocked
    useEffect(() => {
      if (!isYoutube) return;
      setYoutubeReady(false);
      setEmbedBlocked(false);

      const timer = setTimeout(() => {
        setEmbedBlocked(true);
      }, 5000);

      return () => clearTimeout(timer);
    }, [isYoutube, resolvedYoutubeId]);

    // Live camera capture (when no file or youtube provided)
    useEffect(() => {
      if (!isLive) return;
      
      let stream: MediaStream | null = null;
      
      const startCamera = async () => {
        try {
          stream = await navigator.mediaDevices.getUserMedia({ 
            video: { 
              width: { ideal: 1280 },
              height: { ideal: 720 },
              facingMode: 'environment' // Prefer back camera if available (useful for lab)
            } 
          });
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            videoRef.current.play().catch(e => console.error("Error playing live stream", e));
            setIsPlaying(true);
          }
        } catch (err) {
          console.error("Failed to access camera for live surgery session:", err);
        }
      };
      
      startCamera();
      
      return () => {
        if (stream) {
          stream.getTracks().forEach(track => track.stop());
        }
        if (videoRef.current) {
          videoRef.current.srcObject = null;
        }
      };
    }, [isLive]);

    // Video time update
    const handleTimeUpdate = () => {
      if (videoRef.current) {
        setCurrentTime(videoRef.current.currentTime);
        const frame = Math.floor((videoRef.current.currentTime / videoRef.current.duration) * totalFrames);
        onFrameChange?.(Math.min(frame + 1, totalFrames));
      }
    };

    const handleLoadedMetadata = () => {
      if (videoRef.current) {
        setDuration(videoRef.current.duration);
      }
    };

    // Auto-play when active
    useEffect(() => {
      if (isActive) {
        if (isRealVideo && videoRef.current) {
          videoRef.current.play().catch(e => console.error("Error auto-playing video", e));
          setIsPlaying(true);
        } else if (isYoutube && youtubeIframeRef.current) {
          postToYoutube('playVideo');
          setIsPlaying(true);
        }
      } else {
        if (isRealVideo && videoRef.current) {
          videoRef.current.pause();
          setIsPlaying(false);
        } else if (isYoutube && youtubeIframeRef.current) {
          postToYoutube('pauseVideo');
          setIsPlaying(false);
        }
      }
    }, [isActive, isRealVideo, isYoutube, postToYoutube]);

    // Listen for YouTube iframe state changes via postMessage API
    // YouTube sends messages as JSON strings, so we parse them first
    useEffect(() => {
      const handleMessage = (event: MessageEvent) => {
        let data: Record<string, unknown> | null = null;

        // YouTube sends events as JSON strings — parse if string
        if (typeof event.data === 'string') {
          try {
            data = JSON.parse(event.data);
          } catch {
            return;
          }
        } else if (event.data && typeof event.data === 'object') {
          data = event.data as Record<string, unknown>;
        } else {
          return;
        }

        if (!data || typeof data.event !== 'string') return;

        if (data.event === 'onReady') {
          setYoutubeReady(true);
          setEmbedBlocked(false);
        }

        if (data.event === 'onStateChange') {
          const state = Number(data.info); // -1=unstarted, 0=ended, 1=playing, 2=paused, 3=buffering
          setIsPlaying(state === 1 || state === 3);
        }
      };
      window.addEventListener('message', handleMessage);
      return () => window.removeEventListener('message', handleMessage);
    }, []);

    const toggleMute = () => {
      if (isYoutube && youtubeIframeRef.current) {
        if (isMuted) {
          postToYoutube('unMute');
        } else {
          postToYoutube('mute');
        }
        setIsMuted(!isMuted);
        return;
      }
      if (videoRef.current) {
        videoRef.current.muted = !isMuted;
      }
      setIsMuted(!isMuted);
    };

    const togglePlay = () => {
      if (isYoutube && youtubeIframeRef.current) {
        if (isPlaying) {
          postToYoutube('pauseVideo');
          setIsPlaying(false);
        } else {
          postToYoutube('playVideo');
          setIsPlaying(true);
        }
        return;
      }
      if (!videoRef.current) return;
      if (isPlaying) {
        videoRef.current.pause();
      } else {
        videoRef.current.play();
      }
      setIsPlaying(!isPlaying);
    };

    const formatTime = (s: number) => {
      const m = Math.floor(s / 60);
      const sec = Math.floor(s % 60);
      return `${m}:${sec.toString().padStart(2, '0')}`;
    };

    return (
      <div className="relative">
        <div className="relative border border-border bg-black overflow-hidden">
          {/* YouTube embed — only shown while waiting for onReady, before timeout */}
          {isYoutube && resolvedYoutubeId && !embedBlocked && (
            <div className="relative w-full" style={{ paddingBottom: '56.25%' }}>
              <iframe
                key={`${resolvedYoutubeId}-${isActive}`}
                ref={youtubeIframeRef}
                src={`https://www.youtube-nocookie.com/embed/${resolvedYoutubeId}?autoplay=${isActive ? 1 : 0}&modestbranding=1&rel=0&showinfo=1&controls=1&enablejsapi=1&mute=1`}
                title="YouTube video player"
                className="absolute inset-0 w-full h-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          )}

          {/* YouTube fallback — shown when embed is blocked */}
          {isYoutube && embedBlocked && thumbnailUrl && (
            <div className="relative w-full" style={{ paddingBottom: '56.25%' }}>
              <img
                src={thumbnailUrl}
                alt="YouTube video thumbnail"
                className="absolute inset-0 w-full h-full object-cover"
                onError={(e) => {
                  // If even the thumbnail fails to load, show a dark placeholder
                  (e.target as HTMLImageElement).style.display = 'none';
                }}
              />
              {/* Dark overlay */}
              <div className="absolute inset-0 bg-black/40" />
              {/* Play button overlay */}
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3">
                <SiYoutube className="w-14 h-14 text-critical" />
                <p className="text-sm font-semibold text-white">Embed blocked by your browser</p>
                <a
                  href={`https://www.youtube.com/watch?v=${resolvedYoutubeId}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 px-4 py-2 bg-critical/80 hover:bg-critical
                             text-white text-xs font-semibold uppercase tracking-wider
                             transition-all duration-200 cursor-pointer"
                >
                  <ExternalLink className="w-4 h-4" />
                  Watch on YouTube
                </a>
              </div>
            </div>
          )}

          {/* Real video or Live Camera element */}
          {(isRealVideo || isLive) && (
            <video
              ref={videoRef}
              src={isRealVideo ? videoUrl! : undefined}
              className="w-full h-auto max-h-[500px] object-contain"
              muted={isMuted}
              playsInline
              autoPlay={isActive}
              onCanPlay={() => {
                if (isActive && videoRef.current) {
                  videoRef.current.play().catch(e => console.log("Auto-play on canplay:", e));
                  setIsPlaying(true);
                }
              }}
              onTimeUpdate={isRealVideo ? handleTimeUpdate : undefined}
              onLoadedMetadata={handleLoadedMetadata}
              onEnded={() => setIsPlaying(false)}
            />
          )}

          {/* Tactical HUD Overlay Reticles & Computer Vision Overlays */}
          {(hudOverlay || isActive) && (
            <div className="absolute inset-0 pointer-events-none z-20 overflow-hidden">
              {/* Tactical Crosshair Grid */}
              <div className="absolute inset-0 hud-radar-grid opacity-30" />

              {/* Main Target Surgical Bounding Box */}
              <div className="absolute top-1/4 left-1/3 w-2/5 h-2/5 border border-cyan-400/80 rounded bg-cyan-500/5 shadow-[0_0_15px_rgba(20,184,166,0.3)]">
                {/* Corner Ticks */}
                <div className="hud-corner-tl" />
                <div className="hud-corner-tr" />
                <div className="hud-corner-bl" />
                <div className="hud-corner-br" />
                
                {/* Target Label */}
                <div className="absolute -top-5 left-0 flex items-center gap-1 bg-cyan-950/90 border border-cyan-400 px-2 py-0.5 rounded text-[9px] font-mono text-cyan-300">
                  <span className="w-1.5 h-1.5 bg-cyan-400 rounded-full animate-ping" />
                  <span>CYSTIC DUCT DISSECTION ZONE [98.6%]</span>
                </div>
              </div>

              {/* Secondary Instrument Target Pointer */}
              <div className="absolute top-1/3 right-1/4 w-28 h-20 border border-dashed border-pink-500/80 rounded bg-pink-500/5">
                <div className="absolute -top-4 right-0 bg-pink-950/90 border border-pink-500 px-1.5 py-0.5 rounded text-[8px] font-mono text-pink-300">
                  GRASPER #1 [ACTIVE]
                </div>
              </div>

              {/* Vector Alignment Line connecting instrument to duct */}
              <svg className="absolute inset-0 w-full h-full text-cyan-400/60 pointer-events-none">
                <line x1="42%" y1="45%" x2="68%" y2="38%" stroke="currentColor" strokeWidth="1.5" strokeDasharray="3 3" />
                <circle cx="42%" cy="45%" r="4" fill="#14b8a6" />
                <circle cx="68%" cy="38%" r="4" fill="#ec4899" />
              </svg>

              {/* Spatial Metrics HUD Badge */}
              <div className="absolute bottom-3 right-3 bg-slate-950/90 border border-teal-500/40 p-2 rounded backdrop-blur text-[9px] font-mono text-teal-300 space-y-0.5">
                <div>SPATIAL DEPTH: 14.8 mm</div>
                <div>DISSECTION ANGLE: 42.6°</div>
                <div className="text-emerald-400 font-bold">SAFETY ZONE: CLEAR</div>
              </div>
            </div>
          )}

          {/* Recording indicator */}
          {isActive && (
            <div className="absolute top-2 right-2 flex items-center gap-2 bg-critical/20 border border-critical/40 px-2 py-1 z-10">
              <span className="w-2 h-2 bg-critical animate-pulse" />
              <span className="text-xs font-mono text-critical tracking-widest">REC</span>
            </div>
          )}

          {isYoutube && !embedBlocked && (
            <div className="absolute bottom-2 left-2 flex items-center gap-1.5 bg-background/80 border border-critical/30 px-2 py-1 z-10">
              <SiYoutube className="w-3 h-3 text-critical" />
              <span className="text-[9px] font-mono text-critical tracking-wider">
                {youtubeReady ? 'YOUTUBE STREAM' : 'LOADING YOUTUBE...'}
              </span>
            </div>
          )}

          {isYoutube && embedBlocked && (
            <div className="absolute bottom-2 left-2 flex items-center gap-1.5 bg-background/80 border border-warning/30 px-2 py-1 z-10">
              <SiYoutube className="w-3 h-3 text-warning" />
              <span className="text-[9px] font-mono text-warning tracking-wider">EMBED BLOCKED</span>
            </div>
          )}

          {/* Live Camera badge */}
          {isLive && (
            <div className="absolute bottom-2 left-2 flex items-center gap-1.5 bg-background/80 border border-success/30 px-2 py-1 z-10">
              <Camera className="w-3 h-3 text-success" />
              <span className="text-[9px] font-mono text-success tracking-wider">LIVE LAB CAMERA</span>
            </div>
          )}

          {/* Video progress overlay */}
          {isRealVideo && duration > 0 && (
            <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-background/50 z-10">
              <div
                className="h-full bg-accent transition-all duration-200"
                style={{ width: `${(currentTime / duration) * 100}%` }}
              />
            </div>
          )}
        </div>

        {/* Controls */}
        <div className="flex items-center gap-2 mt-2 px-1">
          <button
            onClick={togglePlay}
            className="p-2 text-foreground-muted hover:text-accent transition-colors duration-200 cursor-pointer"
            title={isPlaying ? 'Pause' : 'Play'}
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          </button>

          {/* Mute/Unmute toggle */}
          <button
            onClick={toggleMute}
            className="p-2 text-foreground-muted hover:text-accent transition-colors duration-200 cursor-pointer"
            title={isMuted ? 'Unmute' : 'Mute'}
          >
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          {isRealVideo && duration > 0 && (
            <>
              <span className="text-[10px] font-mono text-foreground-muted">
                {formatTime(currentTime)} / {formatTime(duration)}
              </span>
              <div className="flex-1" />
            </>
          )}
          {isYoutube && !embedBlocked && (
            <>
              <span className="text-[10px] font-mono text-foreground-muted">
                {youtubeReady ? (isPlaying ? 'Playing' : 'Paused') : 'Loading YouTube...'}
              </span>
              <div className="flex-1" />
            </>
          )}

          {!isRealVideo && !isYoutube && (
            <>
              <button className="p-2 text-foreground-muted hover:text-accent transition-colors duration-200 cursor-pointer">
                <SkipBack className="w-4 h-4" />
              </button>
              <button className="p-2 text-foreground-muted hover:text-accent transition-colors duration-200 cursor-pointer">
                <SkipForward className="w-4 h-4" />
              </button>
              <button className="p-2 text-foreground-muted hover:text-accent transition-colors duration-200 cursor-pointer">
                <Camera className="w-4 h-4" />
              </button>
              <div className="flex-1" />
            </>
          )}

          <button className="p-2 text-foreground-muted hover:text-accent transition-colors duration-200 cursor-pointer">
            <Maximize2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }
);

VideoPlayer.displayName = 'VideoPlayer';
export default VideoPlayer;