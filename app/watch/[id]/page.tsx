'use client';

import React, { useEffect, useState, useRef, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { getMovieById, getEpisodesByMovie, logWatchHistory, Movie, Episode, AudioTrack } from '@/lib/firestore';
import { useAuth } from '@/components/AuthProvider';
import Link from 'next/link';
import {
  FiArrowLeft,
  FiDownload,
  FiVolume2,
  FiVolumeX,
  FiMaximize,
  FiMinimize,
  FiPlay,
  FiPause,
  FiRotateCcw,
  FiRotateCw,
  FiCheck,
  FiLayers,
  FiInfo,
  FiX,
} from 'react-icons/fi';
import { MdLanguage, MdAudiotrack } from 'react-icons/md';

export const dynamic = 'force-dynamic';

function formatDrivePreview(url: string): string {
  if (!url) return '';
  const match = url.match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (match) {
    return `https://drive.google.com/file/d/${match[1]}/preview`;
  }
  return url;
}

function formatDriveDownload(url: string): string {
  if (!url) return '';
  const match = url.match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (match) {
    return `https://drive.google.com/uc?export=download&id=${match[1]}`;
  }
  return url;
}

function isDrive(url: string): boolean {
  return typeof url === 'string' && url.includes('drive.google.com');
}

function isDirectVideo(url: string): boolean {
  if (!url) return false;
  const clean = url.split('?')[0].toLowerCase();
  return (
    clean.endsWith('.mp4') ||
    clean.endsWith('.webm') ||
    clean.endsWith('.ogg') ||
    clean.endsWith('.mkv') ||
    clean.endsWith('.mov') ||
    clean.endsWith('.m3u8')
  );
}

export default function WatchPage() {
  const params = useParams();
  const router = useRouter();
  const { userData } = useAuth();
  const movieId = params?.id as string;

  const [movie, setMovie] = useState<Movie | null>(null);
  const [episodes, setEpisodes] = useState<Episode[]>([]);
  const [selectedEpisode, setSelectedEpisode] = useState<Episode | null>(null);
  const [loading, setLoading] = useState(true);

  // Audio track selection state
  const [availableTracks, setAvailableTracks] = useState<AudioTrack[]>([]);
  const [currentTrackIndex, setCurrentTrackIndex] = useState<number>(0);
  const [showAudioMenu, setShowAudioMenu] = useState<boolean>(false);
  const [embeddedMode, setEmbeddedMode] = useState<boolean>(false);

  // Player controls state (for HTML5 video)
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const playerContainerRef = useRef<HTMLDivElement | null>(null);
  const targetSeekTimeRef = useRef<number | null>(null);
  const wasPlayingRef = useRef<boolean>(false);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);
  const [volume, setVolume] = useState<number>(1);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [showControls, setShowControls] = useState<boolean>(true);
  const [feedbackNotice, setFeedbackNotice] = useState<string>('');
  const controlsTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Load Movie & Episodes
  useEffect(() => {
    let isMounted = true;
    async function loadData() {
      if (!movieId) return;
      try {
        setLoading(true);
        const m = await getMovieById(movieId);
        if (!isMounted) return;
        if (!m) {
          router.push('/movies');
          return;
        }
        setMovie(m);

        if (m.type === 'series') {
          const eps = await getEpisodesByMovie(movieId);
          if (isMounted) {
            setEpisodes(eps);
            if (eps.length > 0) {
              setSelectedEpisode(eps[0]);
            }
          }
        }

        // Log watch history
        if (userData?.uid) {
          logWatchHistory(userData.uid, movieId, m.type || 'movie', m.title);
        }
      } catch (err) {
        console.error('Failed to load movie:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    loadData();
    return () => {
      isMounted = false;
    };
  }, [movieId, router, userData]);

  // Compute available audio tracks whenever movie or episode changes
  useEffect(() => {
    const activeItem = selectedEpisode || movie;
    if (!activeItem) return;

    const tracks: AudioTrack[] = [];
    // 1. If explicit audioTracks array exists
    if (activeItem.audioTracks && activeItem.audioTracks.length > 0) {
      tracks.push(...activeItem.audioTracks);
    } else if (activeItem.videoUrl) {
      // Default track from videoUrl
      tracks.push({
        language: 'Default Audio',
        url: activeItem.videoUrl,
        label: 'Original',
      });
    }

    setAvailableTracks(tracks);
    setCurrentTrackIndex(0);
    setEmbeddedMode(false);
  }, [movie, selectedEpisode]);

  // Active video URL derived from selected audio track
  const activeVideoUrl = availableTracks[currentTrackIndex]?.url || selectedEpisode?.videoUrl || movie?.videoUrl || '';
  const currentLanguage = availableTracks[currentTrackIndex]?.language || 'Original';

  // Flash on-screen indicator (helpful for TV remote & mobile)
  const triggerNotice = useCallback((text: string) => {
    setFeedbackNotice(text);
    setTimeout(() => setFeedbackNotice(''), 1500);
  }, []);

  // Show/Hide controls with auto fade (keeps open if audio menu is active)
  const resetControlsTimer = useCallback(() => {
    setShowControls(true);
    if (controlsTimeoutRef.current) {
      clearTimeout(controlsTimeoutRef.current);
    }
    controlsTimeoutRef.current = setTimeout(() => {
      if (isPlaying && !showAudioMenu) {
        setShowControls(false);
      }
    }, 3500);
  }, [isPlaying, showAudioMenu]);

  // Audio track switch handler (preserves playback position in HTML5 video)
  const handleSelectAudioTrack = (index: number) => {
    if (index === currentTrackIndex) {
      setShowAudioMenu(false);
      return;
    }
    const savedTime = videoRef.current ? videoRef.current.currentTime : currentTime;
    const wasPlaying = isPlaying || (videoRef.current ? !videoRef.current.paused : false);

    // If tracks are embedded inside the same video stream
    const el = videoRef.current as any;
    if (embeddedMode && el && el.audioTracks && el.audioTracks.length > index) {
      for (let t = 0; t < el.audioTracks.length; t++) {
        el.audioTracks[t].enabled = t === index;
      }
      setCurrentTrackIndex(index);
      setShowAudioMenu(false);
      triggerNotice(`Audio: ${availableTracks[index].language}`);
      return;
    }

    targetSeekTimeRef.current = savedTime;
    wasPlayingRef.current = wasPlaying;
    setCurrentTrackIndex(index);
    setShowAudioMenu(false);
    triggerNotice(`Audio: ${availableTracks[index].language}`);

    // Reapply time after switch (fallback if metadata was already loaded)
    setTimeout(() => {
      if (videoRef.current && targetSeekTimeRef.current !== null && targetSeekTimeRef.current > 0) {
        videoRef.current.currentTime = targetSeekTimeRef.current;
        targetSeekTimeRef.current = null;
        if (wasPlaying) videoRef.current.play().catch(() => {});
      }
    }, 250);
  };

  // Video play/pause toggle
  const togglePlay = () => {
    if (!videoRef.current) return;
    if (videoRef.current.paused) {
      videoRef.current.play();
      setIsPlaying(true);
      triggerNotice('Play');
    } else {
      videoRef.current.pause();
      setIsPlaying(false);
      triggerNotice('Pause');
    }
    resetControlsTimer();
  };

  // Seek +/- seconds
  const seekRelative = (sec: number) => {
    if (!videoRef.current) return;
    const target = Math.max(0, Math.min(videoRef.current.duration || 0, videoRef.current.currentTime + sec));
    videoRef.current.currentTime = target;
    triggerNotice(sec > 0 ? `+${sec}s` : `${sec}s`);
    resetControlsTimer();
  };

  // Fullscreen toggle (works on TV, Mobile, and PC)
  const toggleFullscreen = () => {
    const elem = playerContainerRef.current;
    if (!elem) return;

    if (!document.fullscreenElement) {
      if (elem.requestFullscreen) {
        elem.requestFullscreen();
      }
      setIsFullscreen(true);
      triggerNotice('Fullscreen');
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen();
      }
      setIsFullscreen(false);
      triggerNotice('Windowed');
    }
  };

  // Volume toggle/change
  const toggleMute = () => {
    if (!videoRef.current) return;
    videoRef.current.muted = !isMuted;
    setIsMuted(!isMuted);
    triggerNotice(!isMuted ? 'Muted' : 'Unmuted');
  };

  const changeVolume = (newVol: number) => {
    if (!videoRef.current) return;
    const clamped = Math.max(0, Math.min(1, newVol));
    videoRef.current.volume = clamped;
    setVolume(clamped);
    setIsMuted(clamped === 0);
    triggerNotice(`Volume: ${Math.round(clamped * 100)}%`);
  };

  // TV & PC Keyboard Shortcuts Listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Avoid firing when typing in an input
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) return;

      switch (e.key) {
        case 'Escape':
          if (showAudioMenu) {
            e.preventDefault();
            setShowAudioMenu(false);
          }
          break;
        case ' ':
        case 'k':
        case 'K':
          e.preventDefault();
          togglePlay();
          break;
        case 'ArrowLeft':
        case 'j':
        case 'J':
          e.preventDefault();
          seekRelative(-10);
          break;
        case 'ArrowRight':
        case 'l':
        case 'L':
          e.preventDefault();
          seekRelative(10);
          break;
        case 'ArrowUp':
          e.preventDefault();
          changeVolume(volume + 0.1);
          break;
        case 'ArrowDown':
          e.preventDefault();
          changeVolume(volume - 0.1);
          break;
        case 'f':
        case 'F':
          e.preventDefault();
          toggleFullscreen();
          break;
        case 'm':
        case 'M':
          e.preventDefault();
          toggleMute();
          break;
        case 'a':
        case 'A':
          e.preventDefault();
          if (availableTracks.length > 1) {
            const nextIdx = (currentTrackIndex + 1) % availableTracks.length;
            handleSelectAudioTrack(nextIdx);
          } else {
            setShowAudioMenu((prev) => !prev);
          }
          break;
        default:
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isPlaying, volume, isMuted, currentTrackIndex, availableTracks, showAudioMenu]);

  // Format seconds to mm:ss or hh:mm:ss
  const formatTime = (secs: number) => {
    if (isNaN(secs)) return '00:00';
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = Math.floor(secs % 60);
    if (h > 0) {
      return `${h}:${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
    }
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#202124] flex flex-col items-center justify-center text-white p-4">
        <div className="w-12 h-12 border-4 border-[#4285F4] border-t-transparent rounded-full animate-spin mb-4" />
        <p className="text-[#9aa0a6] text-sm animate-pulse">Loading player...</p>
      </div>
    );
  }

  if (!movie) {
    return (
      <div className="min-h-screen bg-[#202124] flex flex-col items-center justify-center text-white p-4">
        <h2 className="text-xl font-bold mb-2">Movie Not Found</h2>
        <Link href="/movies" className="text-[#4285F4] hover:underline flex items-center gap-2">
          <FiArrowLeft /> Back to browse
        </Link>
      </div>
    );
  }

  const isGoogleDrive = isDrive(activeVideoUrl);
  const isDirect = isDirectVideo(activeVideoUrl);
  const downloadUrl = isGoogleDrive ? formatDriveDownload(activeVideoUrl) : activeVideoUrl;
  const embedUrl = isGoogleDrive ? formatDrivePreview(activeVideoUrl) : activeVideoUrl;

  return (
    <div className="min-h-screen bg-[#202124] text-white flex flex-col">
      {/* Top Header Bar */}
      <header className="flex items-center justify-between px-4 py-3 bg-[#303134]/90 backdrop-blur border-b border-[#3c4043] sticky top-0 z-40">
        <div className="flex items-center gap-3">
          <button
            onClick={() => router.back()}
            className="p-2 rounded-full hover:bg-[#3c4043] transition text-[#e8eaed]"
            title="Go Back"
          >
            <FiArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-base sm:text-lg font-medium text-[#e8eaed] line-clamp-1">
              {movie.title}
              {selectedEpisode && (
                <span className="text-[#9aa0a6] text-sm ml-2 font-normal">
                  (S{selectedEpisode.season} E{selectedEpisode.episode}: {selectedEpisode.title})
                </span>
              )}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Audio Track Selector Pill in Top Bar */}
          {availableTracks.length > 0 && (
            <div className="relative">
              <button
                onClick={() => setShowAudioMenu(!showAudioMenu)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition ${
                  availableTracks.length > 1
                    ? 'bg-[#4285F4]/20 border-[#4285F4] text-[#8ab4f8] hover:bg-[#4285F4]/30'
                    : 'bg-[#3c4043] border-[#5f6368] text-[#e8eaed]'
                }`}
                title="Select Audio Track (Press 'A' on TV/Keyboard)"
              >
                <MdLanguage className="w-4 h-4" />
                <span>{currentLanguage}</span>
                {availableTracks.length > 1 && (
                  <span className="bg-[#4285F4] text-white text-[10px] px-1.5 py-0.2 rounded-full font-bold ml-1">
                    {availableTracks.length}
                  </span>
                )}
              </button>

              {/* Audio Dropdown Menu */}
              {showAudioMenu && (
                <div className="absolute right-0 mt-2 w-56 bg-[#303134] border border-[#3c4043] rounded-xl shadow-2xl z-50 overflow-hidden py-1">
                  <div className="px-3 py-2 border-b border-[#3c4043] text-xs font-medium text-[#9aa0a6] flex items-center justify-between">
                    <span>Choose Audio Language</span>
                    <span className="text-[10px] text-[#8ab4f8]">Press 'A' to switch</span>
                  </div>
                  {availableTracks.map((track, idx) => (
                    <button
                      key={idx}
                      onClick={() => handleSelectAudioTrack(idx)}
                      className={`w-full px-3 py-2.5 text-left text-xs flex items-center justify-between hover:bg-[#3c4043] transition ${
                        idx === currentTrackIndex ? 'text-[#8ab4f8] font-bold bg-[#4285F4]/10' : 'text-[#e8eaed]'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <MdLanguage className="w-4 h-4 text-[#9aa0a6]" />
                        <span>{track.language}</span>
                        {track.label && (
                          <span className="text-[10px] bg-[#3c4043] px-1.5 py-0.5 rounded text-[#9aa0a6]">
                            {track.label}
                          </span>
                        )}
                      </div>
                      {idx === currentTrackIndex && <FiCheck className="w-4 h-4 text-[#8ab4f8]" />}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Download Button */}
          {movie.isDownloadable !== false && downloadUrl && (
            <a
              href={downloadUrl}
              target="_blank"
              rel="noopener noreferrer"
              download
              className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#303134] hover:bg-[#3c4043] text-[#8ab4f8] border border-[#5f6368] text-xs font-medium transition"
              title="Download Video"
            >
              <FiDownload className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Download</span>
            </a>
          )}
        </div>
      </header>

      {/* Main Player Screen Area */}
      <main className="flex-1 flex flex-col items-center justify-center p-2 sm:p-4 max-w-7xl mx-auto w-full">
        {/* Ambient Glow Effect Container */}
        <div
          ref={playerContainerRef}
          onMouseMove={resetControlsTimer}
          onTouchStart={resetControlsTimer}
          className="relative w-full aspect-video bg-black rounded-2xl overflow-hidden shadow-2xl border border-[#3c4043] group select-none flex items-center justify-center"
        >
          {/* On-screen Notification Feedback Banner (TV / Mobile feedback) */}
          {feedbackNotice && (
            <div className="absolute top-6 left-1/2 -translate-x-1/2 bg-black/80 backdrop-blur-md px-4 py-2 rounded-full border border-[#4285F4] text-white text-xs sm:text-sm font-semibold tracking-wide z-50 pointer-events-none shadow-xl animate-bounce">
              {feedbackNotice}
            </div>
          )}

          {/* Player Choice: Direct HTML5 Video vs Google Drive / Embed */}
          {isDirect ? (
            /* HTML5 VIDEO PLAYER WITH SMOOTH CROSS-PLATFORM CONTROLS */
            <>
              <video
                ref={videoRef}
                src={activeVideoUrl}
                playsInline
                onClick={togglePlay}
                onLoadedMetadata={() => {
                  if (videoRef.current) {
                    setDuration(videoRef.current.duration || 0);
                    // Restore playback position seamlessly after audio track switch
                    if (targetSeekTimeRef.current !== null && targetSeekTimeRef.current > 0) {
                      videoRef.current.currentTime = targetSeekTimeRef.current;
                      targetSeekTimeRef.current = null;
                      if (wasPlayingRef.current) {
                        videoRef.current.play().catch(() => {});
                      }
                    }
                    // Check for native embedded audio tracks if available
                    const el = videoRef.current as any;
                    if (el && el.audioTracks && el.audioTracks.length > 1) {
                      const embedded: AudioTrack[] = [];
                      let activeIdx = 0;
                      for (let i = 0; i < el.audioTracks.length; i++) {
                        const trk = el.audioTracks[i];
                        if (trk.enabled) activeIdx = i;
                        embedded.push({
                          language: trk.language || trk.label || `Track ${i + 1}`,
                          label: trk.label && trk.language ? trk.label : (i === 0 ? 'Main' : `Track ${i + 1}`),
                          url: activeVideoUrl,
                        });
                      }
                      if (embedded.length > 1 && availableTracks.length <= 1) {
                        setAvailableTracks(embedded);
                        setCurrentTrackIndex(activeIdx);
                        setEmbeddedMode(true);
                      }
                    }
                  }
                }}
                onTimeUpdate={() => {
                  if (videoRef.current) {
                    setCurrentTime(videoRef.current.currentTime);
                    setDuration(videoRef.current.duration || 0);
                  }
                }}
                onEnded={() => setIsPlaying(false)}
                className="w-full h-full object-contain cursor-pointer"
              />

              {/* Overlay Controls */}
              <div
                className={`absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-black/60 flex flex-col justify-between p-4 transition-opacity duration-300 ${
                  showControls ? 'opacity-100' : 'opacity-0 pointer-events-none'
                }`}
              >
                {/* Top Info Overlay */}
                <div className="flex items-center justify-between text-xs sm:text-sm">
                  <span className="font-semibold text-white/90 drop-shadow line-clamp-1 mr-2">
                    {movie.title} • {currentLanguage}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setShowAudioMenu((prev) => !prev);
                        resetControlsTimer();
                      }}
                      className="bg-black/60 hover:bg-[#4285F4]/30 hover:border-[#4285F4] px-3 py-1 rounded-full text-xs text-[#8ab4f8] border border-[#5f6368] flex items-center gap-1.5 transition active:scale-95 shadow-md"
                      title="Audio Track Selection (Press 'A')"
                    >
                      <MdAudiotrack className="w-4 h-4 text-[#8ab4f8]" />
                      <span>{currentLanguage}</span>
                      {availableTracks.length > 1 && (
                        <span className="bg-[#4285F4] text-white text-[10px] px-1.5 py-0.2 rounded-full font-bold ml-0.5">
                          {availableTracks.length}
                        </span>
                      )}
                    </button>
                  </div>
                </div>

                {/* Big Center Play / Pause Indicator */}
                <div className="flex items-center justify-center gap-6">
                  <button
                    onClick={() => seekRelative(-10)}
                    className="p-3 rounded-full bg-black/50 hover:bg-black/80 text-white transition active:scale-95"
                    title="-10s (Left Arrow)"
                  >
                    <FiRotateCcw className="w-5 h-5 sm:w-6 sm:h-6" />
                  </button>

                  <button
                    onClick={togglePlay}
                    className="p-4 sm:p-5 rounded-full bg-[#4285F4] hover:bg-[#3367d6] text-white shadow-lg transition active:scale-95"
                    title="Play/Pause (Space)"
                  >
                    {isPlaying ? (
                      <FiPause className="w-7 h-7 sm:w-9 sm:h-9" />
                    ) : (
                      <FiPlay className="w-7 h-7 sm:w-9 sm:h-9 translate-x-0.5" />
                    )}
                  </button>

                  <button
                    onClick={() => seekRelative(10)}
                    className="p-3 rounded-full bg-black/50 hover:bg-black/80 text-white transition active:scale-95"
                    title="+10s (Right Arrow)"
                  >
                    <FiRotateCw className="w-5 h-5 sm:w-6 sm:h-6" />
                  </button>
                </div>

                {/* Bottom Bar: Progress Slider & Controls */}
                <div className="flex flex-col gap-2">
                  {/* Progress Seek Bar */}
                  <div className="flex items-center gap-3">
                    <span className="text-[11px] sm:text-xs text-[#9aa0a6] font-mono">
                      {formatTime(currentTime)}
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={duration || 100}
                      value={currentTime}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        setCurrentTime(val);
                        if (videoRef.current) videoRef.current.currentTime = val;
                      }}
                      className="flex-1 h-1.5 bg-[#3c4043] rounded-lg appearance-none cursor-pointer accent-[#4285F4]"
                    />
                    <span className="text-[11px] sm:text-xs text-[#9aa0a6] font-mono">
                      {formatTime(duration)}
                    </span>
                  </div>

                  {/* Buttons Row */}
                  <div className="flex items-center justify-between text-white">
                    <div className="flex items-center gap-3">
                      <button onClick={togglePlay} className="hover:text-[#4285F4] transition">
                        {isPlaying ? <FiPause className="w-5 h-5" /> : <FiPlay className="w-5 h-5" />}
                      </button>

                      <div className="flex items-center gap-2">
                        <button onClick={toggleMute} className="hover:text-[#4285F4] transition">
                          {isMuted ? <FiVolumeX className="w-5 h-5" /> : <FiVolume2 className="w-5 h-5" />}
                        </button>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={isMuted ? 0 : volume}
                          onChange={(e) => changeVolume(parseFloat(e.target.value))}
                          className="w-16 sm:w-20 h-1 bg-[#3c4043] rounded appearance-none cursor-pointer accent-[#4285F4]"
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-2 sm:gap-3">
                      {/* Audio Track Chooser Button in Player Control Bar */}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setShowAudioMenu((prev) => !prev);
                          resetControlsTimer();
                        }}
                        className={`px-2.5 py-1.5 rounded-lg transition flex items-center gap-1.5 text-xs font-medium border ${
                          showAudioMenu
                            ? 'bg-[#4285F4] border-[#4285F4] text-white shadow-lg shadow-[#4285F4]/30'
                            : 'bg-black/40 border-[#5f6368]/60 text-[#e8eaed] hover:text-white hover:border-[#4285F4] hover:bg-[#3c4043]'
                        }`}
                        title="Choose Audio Track (Press 'A')"
                      >
                        <MdAudiotrack className="w-4 h-4 text-[#8ab4f8]" />
                        <span className="hidden sm:inline">{currentLanguage}</span>
                        {availableTracks.length > 1 && (
                          <span className="text-[10px] bg-[#4285F4]/30 text-[#8ab4f8] px-1.5 py-0.2 rounded font-bold">
                            {availableTracks.length}
                          </span>
                        )}
                      </button>

                      <button
                        onClick={toggleFullscreen}
                        className="p-1.5 rounded-lg hover:bg-[#3c4043] hover:text-[#4285F4] transition text-white"
                        title="Fullscreen (F)"
                      >
                        {isFullscreen ? <FiMinimize className="w-5 h-5" /> : <FiMaximize className="w-5 h-5" />}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </>
          ) : (
            /* GOOGLE DRIVE / IFRAME PLAYER */
            <div className="w-full h-full relative">
              <iframe
                key={embedUrl}
                src={embedUrl}
                allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
                allowFullScreen
                className="w-full h-full border-0 rounded-2xl"
                title={movie.title}
              />

              {/* Fast Language Switcher Overlay Badge for Google Drive */}
              <div className="absolute top-4 right-4 z-20">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowAudioMenu((prev) => !prev);
                  }}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold shadow-lg backdrop-blur transition active:scale-95 border ${
                    availableTracks.length > 1
                      ? 'bg-black/80 hover:bg-black text-[#8ab4f8] border-[#4285F4]'
                      : 'bg-black/70 hover:bg-black text-[#e8eaed] border-[#5f6368]'
                  }`}
                  title="Choose Audio Track"
                >
                  <MdAudiotrack className="w-4 h-4 text-[#4285F4]" />
                  <span>Audio: {currentLanguage}</span>
                  {availableTracks.length > 1 && (
                    <span className="bg-[#4285F4] text-white text-[10px] px-1.5 py-0.2 rounded-full font-bold ml-1">
                      {availableTracks.length}
                    </span>
                  )}
                </button>
              </div>
            </div>
          )}

          {/* Audio Selection Modal / Popup (Works in windowed & Fullscreen mode) */}
          {showAudioMenu && (
            <div
              className="absolute inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4 transition-all duration-200"
              onClick={() => setShowAudioMenu(false)}
            >
              <div
                className="bg-[#202124] border border-[#3c4043] rounded-2xl p-5 w-full max-w-sm sm:max-w-md shadow-2xl relative text-white animate-in fade-in zoom-in-95 duration-150"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#3c4043]">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-xl bg-[#4285F4]/10 text-[#4285F4]">
                      <MdAudiotrack className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-base text-[#e8eaed]">Select Audio Track</h3>
                      <p className="text-[11px] text-[#9aa0a6]">
                        {availableTracks.length} {availableTracks.length === 1 ? 'track' : 'tracks'} available
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => setShowAudioMenu(false)}
                    className="p-1.5 rounded-full text-[#9aa0a6] hover:text-white hover:bg-[#3c4043] transition"
                    title="Close (Esc)"
                  >
                    <FiX className="w-5 h-5" />
                  </button>
                </div>

                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {availableTracks.map((track, idx) => {
                    const isSelected = idx === currentTrackIndex;
                    return (
                      <button
                        key={idx}
                        onClick={() => handleSelectAudioTrack(idx)}
                        className={`w-full px-4 py-3 rounded-xl text-left text-xs sm:text-sm flex items-center justify-between transition group ${
                          isSelected
                            ? 'bg-[#4285F4]/20 border border-[#4285F4] text-white font-medium shadow-md'
                            : 'bg-[#303134]/80 border border-[#3c4043]/60 text-[#e8eaed] hover:bg-[#3c4043] hover:text-white'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-9 h-9 rounded-lg flex items-center justify-center text-xs font-bold transition shrink-0 ${
                              isSelected
                                ? 'bg-[#4285F4] text-white'
                                : 'bg-[#3c4043] text-[#9aa0a6] group-hover:bg-[#5f6368] group-hover:text-white'
                            }`}
                          >
                            <MdLanguage className="w-5 h-5" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-semibold">{track.language}</span>
                              {track.label && (
                                <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#3c4043] text-[#8ab4f8] border border-[#5f6368]/60 font-medium">
                                  {track.label}
                                </span>
                              )}
                              {isSelected && (
                                <span className="text-[10px] px-1.5 py-0.2 rounded bg-[#4285F4] text-white font-semibold">
                                  Active
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] text-[#9aa0a6]">
                              {isSelected ? 'Currently playing' : 'Click to switch audio'}
                            </span>
                          </div>
                        </div>
                        {isSelected ? (
                          <div className="w-6 h-6 rounded-full bg-[#4285F4] flex items-center justify-center text-white shrink-0">
                            <FiCheck className="w-4 h-4 stroke-[3]" />
                          </div>
                        ) : (
                          <div className="w-5 h-5 rounded-full border border-[#5f6368] group-hover:border-[#9aa0a6] shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {availableTracks.length <= 1 && (
                  <div className="mt-3 p-3 rounded-xl bg-[#303134]/50 border border-[#3c4043] text-[11px] text-[#9aa0a6] flex items-center gap-2">
                    <FiInfo className="w-4 h-4 text-[#8ab4f8] shrink-0" />
                    <span>Single audio stream active. Additional audio tracks can be added in the Admin panel.</span>
                  </div>
                )}

                <div className="mt-4 pt-3 border-t border-[#3c4043] flex items-center justify-between text-[11px] text-[#9aa0a6]">
                  <span>Shortcut: <kbd className="px-1.5 py-0.5 rounded bg-[#3c4043] text-[#e8eaed] font-mono">A</kbd> key</span>
                  <span>Close: <kbd className="px-1.5 py-0.5 rounded bg-[#3c4043] text-[#e8eaed] font-mono">Esc</kbd></span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Device Shortcut & TV Navigation Helper Card */}
        <div className="w-full mt-4 p-4 rounded-xl bg-[#303134] border border-[#3c4043] flex flex-wrap items-center justify-between gap-4 text-xs text-[#9aa0a6]">
          <div className="flex items-center gap-2">
            <FiInfo className="w-4 h-4 text-[#8ab4f8]" />
            <span>
              <strong>Smart TV & Keyboard Controls:</strong> Space/Enter (Play/Pause) • Arrows (Seek ±10s / Vol) • F (Fullscreen) • A (Audio Track)
            </span>
          </div>
          {availableTracks.length > 1 && (
            <div className="flex items-center gap-2">
              <span className="text-[#e8eaed] font-medium">Available Audio:</span>
              {availableTracks.map((t, i) => (
                <button
                  key={i}
                  onClick={() => handleSelectAudioTrack(i)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition ${
                    i === currentTrackIndex
                      ? 'bg-[#4285F4] text-white font-bold'
                      : 'bg-[#3c4043] text-[#e8eaed] hover:bg-[#5f6368]'
                  }`}
                >
                  {t.language}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* TV Series Season & Episode Picker */}
        {movie.type === 'series' && episodes.length > 0 && (
          <div className="w-full mt-6">
            <h3 className="text-base font-semibold text-[#e8eaed] mb-3 flex items-center gap-2">
              <FiLayers className="text-[#8ab4f8]" /> Episodes & Seasons
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
              {episodes.map((ep) => {
                const isSelected = selectedEpisode?.id === ep.id;
                return (
                  <button
                    key={ep.id}
                    onClick={() => setSelectedEpisode(ep)}
                    className={`p-3 rounded-xl border text-left transition ${
                      isSelected
                        ? 'bg-[#4285F4]/20 border-[#4285F4] text-white'
                        : 'bg-[#303134] border-[#3c4043] text-[#9aa0a6] hover:bg-[#3c4043] hover:text-[#e8eaed]'
                    }`}
                  >
                    <div className="text-[11px] uppercase tracking-wider font-semibold text-[#8ab4f8] mb-1">
                      S{ep.season} E{ep.episode}
                    </div>
                    <div className="text-xs font-medium line-clamp-1 text-white">{ep.title}</div>
                    {ep.audioTracks && ep.audioTracks.length > 1 && (
                      <div className="text-[10px] text-[#8ab4f8] mt-1">
                        🎧 {ep.audioTracks.length} Audio Tracks
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Movie Details Summary */}
        <div className="w-full mt-6 p-5 rounded-2xl bg-[#303134] border border-[#3c4043]">
          <div className="flex flex-wrap items-center gap-3 mb-2">
            <h2 className="text-xl font-bold text-white">{movie.title}</h2>
            {movie.year && <span className="text-xs text-[#9aa0a6]">{movie.year}</span>}
            {movie.rating && (
              <span className="text-[11px] px-2 py-0.5 rounded bg-[#3c4043] text-[#8ab4f8] font-bold">
                {movie.rating}
              </span>
            )}
            {movie.genre && (
              <span className="text-xs px-2 py-0.5 rounded-full bg-[#3c4043] text-[#e8eaed]">
                {movie.genre}
              </span>
            )}
          </div>
          {movie.description && (
            <p className="text-sm text-[#9aa0a6] leading-relaxed max-w-4xl">{movie.description}</p>
          )}
        </div>
      </main>
    </div>
  );
}
