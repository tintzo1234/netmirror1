'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/AuthProvider';
import { getAllMovies, getEpisodesByMovie, addEpisode } from '@/lib/firestore';
import { uploadFile } from '@/lib/storage';
import toast from 'react-hot-toast';
import Navbar from '@/components/Navbar';
import Link from 'next/link';
import {
  FaArrowLeft,
  FaPlus,
  FaTrash,
  FaTv,
  FaUpload,
  FaCheck,
  FaLink,
  FaLayerGroup,
  FaFilm,
} from 'react-icons/fa';
import AdminGuard from '@/components/AdminGuard';

interface EpisodeFormItem {
  id: string;
  episode: number;
  title: string;
  videoUrl: string;
  duration: string;
  description: string;
  thumbnail: string;
  downloadable: boolean;
  videoFile: File | null;
  thumbnailFile: File | null;
  videoInputMode: 'url' | 'upload';
}

const createNewEpisode = (epNum: number, defaultDownloadable = true): EpisodeFormItem => ({
  id: Math.random().toString(36).substring(2, 9) + Date.now().toString(36),
  episode: epNum,
  title: '',
  videoUrl: '',
  duration: '',
  description: '',
  thumbnail: '',
  downloadable: defaultDownloadable,
  videoFile: null,
  thumbnailFile: null,
  videoInputMode: 'url',
});

export default function AddEpisodePage() {
  const { user, userData } = useAuth();
  const router = useRouter();

  const [seriesList, setSeriesList] = useState<any[]>([]);
  const [selectedMovieId, setSelectedMovieId] = useState<string>('');
  const [season, setSeason] = useState<number>(1);
  const [defaultDownloadable, setDefaultDownloadable] = useState<boolean>(true);

  // Existing episodes in database for current series
  const [existingEpisodes, setExistingEpisodes] = useState<any[]>([]);
  const [fetchingSeries, setFetchingSeries] = useState<boolean>(true);

  // Episodes to add for this season
  const [episodes, setEpisodes] = useState<EpisodeFormItem[]>([createNewEpisode(1)]);

  // Loading & upload progress state
  const [loading, setLoading] = useState<boolean>(false);
  const [savingProgress, setSavingProgress] = useState<{
    current: number;
    total: number;
    status: string;
  } | null>(null);

  // Load all series
  useEffect(() => {
    getAllMovies()
      .then((m) => {
        const seriesOnly = m.filter((x: any) => x.type === 'series');
        setSeriesList(seriesOnly);
        if (seriesOnly.length > 0) {
          setSelectedMovieId(seriesOnly[0].id);
        }
      })
      .catch((err) => {
        console.error('Failed to load series:', err);
        toast.error('Failed to load series list');
      })
      .finally(() => {
        setFetchingSeries(false);
      });
  }, []);

  // Fetch existing episodes whenever selected series changes
  useEffect(() => {
    if (!selectedMovieId) {
      setExistingEpisodes([]);
      return;
    }
    getEpisodesByMovie(selectedMovieId)
      .then((eps) => {
        setExistingEpisodes(eps);
      })
      .catch((err) => {
        console.error('Failed to load existing episodes:', err);
      });
  }, [selectedMovieId]);

  // Whenever season or existing episodes change, calculate next starting episode number
  useEffect(() => {
    const seasonEps = existingEpisodes.filter(
      (e) => Number(e.season) === Number(season)
    );
    const maxEp = seasonEps.reduce(
      (max, e) => Math.max(max, Number(e.episode) || 0),
      0
    );
    const startEp = maxEp + 1;

    // If the episode list only has 1 blank episode, adjust its starting episode number
    setEpisodes((prev) => {
      if (prev.length === 1 && !prev[0].title && !prev[0].videoUrl && !prev[0].videoFile) {
        return [{ ...prev[0], episode: startEp }];
      }
      return prev;
    });
  }, [season, existingEpisodes]);

  if (!user && !userData) return null;

  // Selected series object
  const currentSeries = seriesList.find((s) => s.id === selectedMovieId);

  // Existing episodes in current season
  const currentSeasonExisting = existingEpisodes.filter(
    (e) => Number(e.season) === Number(season)
  );

  // Add more episode items to the current season
  const handleAddEpisodes = (count = 1) => {
    setEpisodes((prev) => {
      const newItems: EpisodeFormItem[] = [];
      const lastEpNum =
        prev.length > 0 ? prev[prev.length - 1].episode : currentSeasonExisting.length;
      for (let i = 1; i <= count; i++) {
        newItems.push(createNewEpisode(lastEpNum + i, defaultDownloadable));
      }
      return [...prev, ...newItems];
    });
  };

  // Remove an episode from list
  const handleRemoveEpisode = (indexToRemove: number) => {
    if (episodes.length <= 1) {
      toast.error('At least one episode is required');
      return;
    }
    setEpisodes((prev) => prev.filter((_, i) => i !== indexToRemove));
  };

  // Update a single episode field
  const handleEpisodeChange = (
    index: number,
    field: keyof EpisodeFormItem,
    value: any
  ) => {
    setEpisodes((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: value };
      return updated;
    });
  };

  // Helper: Apply Series thumbnail to all empty episodes
  const handleApplySeriesThumbnail = () => {
    if (!currentSeries?.thumbnail) {
      toast.error('Selected series does not have a thumbnail');
      return;
    }
    setEpisodes((prev) =>
      prev.map((ep) => ({
        ...ep,
        thumbnail: ep.thumbnail || currentSeries.thumbnail,
      }))
    );
    toast.success('Series thumbnail applied to all episodes!');
  };

  // Helper: Image file upload to Base64 preview
  const handleThumbnailFileUpload = (index: number, file: File | null) => {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toast.error('Thumbnail size should be under 2MB');
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => {
      handleEpisodeChange(index, 'thumbnail', reader.result as string);
      handleEpisodeChange(index, 'thumbnailFile', file);
    };
    reader.readAsDataURL(file);
  };

  // Submit all episodes to Firestore
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedMovieId) {
      toast.error('Please select a Series first');
      return;
    }

    if (episodes.length === 0) {
      toast.error('Please add at least one episode');
      return;
    }

    // Validation: Each episode must have a title and video link/file
    for (let i = 0; i < episodes.length; i++) {
      const ep = episodes[i];
      if (!ep.title.trim()) {
        toast.error(`Episode #${ep.episode} is missing a title`);
        return;
      }
      if (!ep.videoUrl.trim() && !ep.videoFile) {
        toast.error(`Episode #${ep.episode} ("${ep.title}") requires a Video Link or File`);
        return;
      }
    }

    setLoading(true);
    setSavingProgress({ current: 0, total: episodes.length, status: 'Preparing upload...' });

    const fallbackThumb = currentSeries?.thumbnail || '';

    try {
      let savedCount = 0;

      for (let i = 0; i < episodes.length; i++) {
        const ep = episodes[i];
        setSavingProgress({
          current: i + 1,
          total: episodes.length,
          status: `Saving Episode ${ep.episode} of ${episodes.length}: "${ep.title}"...`,
        });

        let finalVideoUrl = ep.videoUrl.trim();
        let finalThumbUrl = ep.thumbnail.trim() || fallbackThumb;

        // If file upload is selected for video
        if (ep.videoFile) {
          finalVideoUrl = await uploadFile(ep.videoFile, 'ep-videos');
        }

        // Save to Firestore
        await addEpisode({
          movieId: selectedMovieId,
          season: Number(season) || 1,
          episode: Number(ep.episode) || i + 1,
          title: ep.title.trim(),
          description: ep.description.trim(),
          duration: ep.duration.trim() || '45m',
          videoUrl: finalVideoUrl,
          thumbnail: finalThumbUrl,
          downloadable: ep.downloadable,
        });

        savedCount++;
      }

      toast.success(
        `Successfully added ${savedCount} episodes to ${currentSeries?.title || 'Series'} (Season ${season})!`,
        { duration: 5000 }
      );
      router.push('/admin');
    } catch (err: any) {
      console.error('Error saving episodes:', err);
      toast.error(err.message || 'Failed to save episodes');
    } finally {
      setLoading(false);
      setSavingProgress(null);
    }
  }

  return (
    <AdminGuard
      requiredPassword="admin@3433"
      storageKey="netmirror_admin_auth"
      title="Admin Portal Lock"
    >
      <div className="min-h-screen bg-[#141414] text-white">
        <Navbar />
        <div className="pt-24 px-4 md:px-8 max-w-4xl mx-auto pb-20">
          {/* Header */}
          <div className="flex items-center justify-between mb-8 pb-4 border-b border-[#333]">
            <div className="flex items-center gap-4">
              <Link
                href="/admin"
                className="p-2.5 rounded-full hover:bg-[#1f1f1f] text-[#808080] hover:text-white transition-colors border border-transparent hover:border-[#444]"
              >
                <FaArrowLeft size={16} />
              </Link>
              <div>
                <h1 className="text-white text-2xl md:text-3xl font-bold flex items-center gap-3">
                  <FaTv className="text-[#E50914]" /> Add Episodes to Season
                </h1>
                <p className="text-[#808080] text-sm mt-1">
                  Choose a series and season, then add multiple episodes at once!
                </p>
              </div>
            </div>

            <span className="hidden sm:inline-block bg-[#E50914]/10 text-[#E50914] text-xs font-bold px-3 py-1.5 rounded-full border border-[#E50914]/30">
              Multi-Episode Uploader
            </span>
          </div>

          <form onSubmit={handleSubmit} className="space-y-8">
            {/* 1. Series & Season Selection Section */}
            <div className="bg-[#1f1f1f] border border-[#333] rounded-xl p-6 shadow-xl space-y-5">
              <h2 className="text-white font-semibold text-lg flex items-center gap-2 pb-3 border-b border-[#333]">
                <FaLayerGroup className="text-[#E50914]" /> Step 1: Select Series & Season
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {/* Series Select */}
                <div className="md:col-span-2">
                  <label className="text-[#808080] text-xs font-medium mb-1.5 block">
                    Choose TV Series *
                  </label>
                  {fetchingSeries ? (
                    <div className="text-sm text-[#808080] py-2">Loading series...</div>
                  ) : seriesList.length === 0 ? (
                    <div className="p-3 bg-[#2a2a2a] rounded text-sm text-[#808080]">
                      No TV Series found. Please add a Series first from{' '}
                      <Link href="/admin/add-movie" className="text-[#E50914] hover:underline">
                        Add Content
                      </Link>
                      .
                    </div>
                  ) : (
                    <select
                      value={selectedMovieId}
                      onChange={(e) => setSelectedMovieId(e.target.value)}
                      required
                      className="w-full bg-[#2a2a2a] border border-[#444] text-white px-4 py-3 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#E50914] text-sm"
                    >
                      {seriesList.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.title} {s.year ? `(${s.year})` : ''}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {/* Season Number Input */}
                <div>
                  <label className="text-[#808080] text-xs font-medium mb-1.5 block">
                    Season Number *
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      value={season}
                      onChange={(e) => setSeason(Math.max(1, parseInt(e.target.value) || 1))}
                      required
                      className="w-full bg-[#2a2a2a] border border-[#444] text-white px-4 py-3 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#E50914] font-bold text-center"
                    />
                    <div className="flex flex-col gap-1">
                      <button
                        type="button"
                        onClick={() => setSeason((s) => s + 1)}
                        className="px-2.5 py-1 bg-[#333] hover:bg-[#444] text-xs font-bold rounded"
                      >
                        ▲
                      </button>
                      <button
                        type="button"
                        onClick={() => setSeason((s) => Math.max(1, s - 1))}
                        className="px-2.5 py-1 bg-[#333] hover:bg-[#444] text-xs font-bold rounded"
                      >
                        ▼
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Status info banner about current season */}
              {currentSeries && (
                <div className="p-3.5 bg-[#262626] rounded-lg border border-[#3a3a3a] flex flex-wrap items-center justify-between gap-3 text-xs text-[#9aa0a6]">
                  <div className="flex items-center gap-3">
                    {currentSeries.thumbnail && (
                      <img
                        src={currentSeries.thumbnail}
                        alt={currentSeries.title}
                        className="w-10 h-10 object-cover rounded"
                      />
                    )}
                    <div>
                      <span className="font-semibold text-white">{currentSeries.title}</span>
                      <p>
                        Season {season} currently has{' '}
                        <strong className="text-[#E50914]">
                          {currentSeasonExisting.length}
                        </strong>{' '}
                        existing episodes in database.
                      </p>
                    </div>
                  </div>

                  {currentSeries.thumbnail && (
                    <button
                      type="button"
                      onClick={handleApplySeriesThumbnail}
                      className="text-xs bg-[#333] hover:bg-[#444] text-[#ccc] hover:text-white px-3 py-1.5 rounded transition"
                      title="Use series poster for all episodes"
                    >
                      Copy Series Poster to Episodes
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* 2. Multiple Episodes List Section */}
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-white font-bold text-xl flex items-center gap-2">
                    <span>Episodes in Season {season}</span>
                    <span className="bg-[#E50914] text-white text-xs px-2.5 py-0.5 rounded-full font-bold">
                      {episodes.length} {episodes.length === 1 ? 'Episode' : 'Episodes'}
                    </span>
                  </h2>
                  <p className="text-[#808080] text-xs mt-0.5">
                    Fill in details for each episode below. You can paste Google Drive links or MP4 links directly!
                  </p>
                </div>

                {/* Quick Add buttons */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleAddEpisodes(1)}
                    className="flex items-center gap-1.5 bg-[#333] hover:bg-[#444] text-white px-3.5 py-2 rounded-lg text-xs font-semibold transition"
                  >
                    <FaPlus size={10} /> Add +1
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddEpisodes(3)}
                    className="flex items-center gap-1.5 bg-[#333] hover:bg-[#444] text-white px-3.5 py-2 rounded-lg text-xs font-semibold transition"
                  >
                    <FaPlus size={10} /> Add +3
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddEpisodes(5)}
                    className="flex items-center gap-1.5 bg-[#E50914]/20 hover:bg-[#E50914]/30 text-[#E50914] border border-[#E50914]/40 px-3.5 py-2 rounded-lg text-xs font-semibold transition"
                  >
                    <FaPlus size={10} /> Add +5
                  </button>
                </div>
              </div>

              {/* Episode Cards */}
              <div className="space-y-4">
                {episodes.map((ep, idx) => (
                  <div
                    key={ep.id}
                    className="bg-[#1f1f1f] border border-[#333] hover:border-[#444] rounded-xl p-5 shadow-lg space-y-4 transition-all"
                  >
                    {/* Card Header */}
                    <div className="flex items-center justify-between pb-3 border-b border-[#2e2e2e]">
                      <div className="flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-lg bg-[#E50914] text-white font-bold flex items-center justify-center text-sm shadow">
                          E{ep.episode}
                        </span>
                        <div>
                          <h3 className="font-semibold text-white text-sm">
                            {ep.title ? ep.title : `Episode ${ep.episode}`}
                          </h3>
                          <span className="text-[#808080] text-xs">
                            Season {season} • Episode {ep.episode}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {/* Remove Episode button */}
                        {episodes.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveEpisode(idx)}
                            className="p-2 text-[#808080] hover:text-[#E50914] hover:bg-[#2e2e2e] rounded-lg transition"
                            title="Remove Episode"
                          >
                            <FaTrash size={13} />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Inputs Row 1: Number, Title, Duration */}
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
                      <div className="sm:col-span-2">
                        <label className="text-[#808080] text-xs font-medium mb-1 block">
                          Ep # *
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={ep.episode}
                          onChange={(e) =>
                            handleEpisodeChange(
                              idx,
                              'episode',
                              Math.max(1, parseInt(e.target.value) || 1)
                            )
                          }
                          required
                          className="w-full bg-[#2a2a2a] border border-[#444] text-white px-3 py-2 rounded-lg text-xs font-bold text-center focus:outline-none focus:ring-1 focus:ring-[#E50914]"
                        />
                      </div>

                      <div className="sm:col-span-7">
                        <label className="text-[#808080] text-xs font-medium mb-1 block">
                          Episode Title *
                        </label>
                        <input
                          type="text"
                          value={ep.title}
                          onChange={(e) => handleEpisodeChange(idx, 'title', e.target.value)}
                          placeholder={`e.g. Episode ${ep.episode} or Pilot`}
                          required
                          className="w-full bg-[#2a2a2a] border border-[#444] text-white px-3 py-2 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-[#E50914] placeholder-[#555]"
                        />
                      </div>

                      <div className="sm:col-span-3">
                        <label className="text-[#808080] text-xs font-medium mb-1 block">
                          Duration
                        </label>
                        <input
                          type="text"
                          value={ep.duration}
                          onChange={(e) => handleEpisodeChange(idx, 'duration', e.target.value)}
                          placeholder="e.g. 45m"
                          className="w-full bg-[#2a2a2a] border border-[#444] text-white px-3 py-2 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-[#E50914] placeholder-[#555]"
                        />
                      </div>
                    </div>

                    {/* Inputs Row 2: Video Link / Upload */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="text-[#808080] text-xs font-medium flex items-center gap-1.5">
                          <FaLink className="text-[#E50914]" /> Video Link / URL *
                        </label>
                        <div className="flex items-center gap-2 text-[11px]">
                          <button
                            type="button"
                            onClick={() => handleEpisodeChange(idx, 'videoInputMode', 'url')}
                            className={`px-2 py-0.5 rounded transition ${
                              ep.videoInputMode === 'url'
                                ? 'bg-[#E50914] text-white font-semibold'
                                : 'text-[#808080] hover:text-white'
                            }`}
                          >
                            Paste Link
                          </button>
                          <button
                            type="button"
                            onClick={() => handleEpisodeChange(idx, 'videoInputMode', 'upload')}
                            className={`px-2 py-0.5 rounded transition ${
                              ep.videoInputMode === 'upload'
                                ? 'bg-[#E50914] text-white font-semibold'
                                : 'text-[#808080] hover:text-white'
                            }`}
                          >
                            Upload File
                          </button>
                        </div>
                      </div>

                      {ep.videoInputMode === 'url' ? (
                        <input
                          type="url"
                          value={ep.videoUrl}
                          onChange={(e) => handleEpisodeChange(idx, 'videoUrl', e.target.value)}
                          placeholder="https://drive.google.com/file/d/... or direct .mp4 link"
                          className="w-full bg-[#2a2a2a] border border-[#444] text-white px-3 py-2.5 rounded-lg text-xs font-mono focus:outline-none focus:ring-1 focus:ring-[#E50914] placeholder-[#555]"
                        />
                      ) : (
                        <label className="flex items-center gap-3 bg-[#2a2a2a] border border-[#444] border-dashed rounded-lg px-4 py-3 cursor-pointer hover:border-[#E50914] transition">
                          <FaUpload className="text-[#808080]" />
                          <span className="text-xs text-[#808080] truncate">
                            {ep.videoFile ? ep.videoFile.name : 'Choose video file (MP4, WebM)'}
                          </span>
                          <input
                            type="file"
                            accept="video/*"
                            onChange={(e) =>
                              handleEpisodeChange(idx, 'videoFile', e.target.files?.[0] || null)
                            }
                            className="hidden"
                          />
                        </label>
                      )}
                    </div>

                    {/* Inputs Row 3: Thumbnail & Description */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
                      {/* Thumbnail URL or File */}
                      <div>
                        <label className="text-[#808080] text-xs font-medium mb-1 block">
                          Thumbnail URL (Optional)
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={ep.thumbnail}
                            onChange={(e) => handleEpisodeChange(idx, 'thumbnail', e.target.value)}
                            placeholder="Image URL or upload image"
                            className="w-full bg-[#2a2a2a] border border-[#444] text-white px-3 py-2 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-[#E50914] placeholder-[#555]"
                          />
                          <label className="p-2 bg-[#333] hover:bg-[#444] rounded-lg cursor-pointer text-[#808080] hover:text-white shrink-0">
                            <FaUpload size={12} />
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) =>
                                handleThumbnailFileUpload(idx, e.target.files?.[0] || null)
                              }
                              className="hidden"
                            />
                          </label>
                        </div>
                      </div>

                      {/* Description */}
                      <div>
                        <label className="text-[#808080] text-xs font-medium mb-1 block">
                          Episode Description (Optional)
                        </label>
                        <input
                          type="text"
                          value={ep.description}
                          onChange={(e) => handleEpisodeChange(idx, 'description', e.target.value)}
                          placeholder="Brief description of this episode..."
                          className="w-full bg-[#2a2a2a] border border-[#444] text-white px-3 py-2 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-[#E50914] placeholder-[#555]"
                        />
                      </div>
                    </div>

                    {/* Downloadable toggle for this episode */}
                    <div className="pt-1 flex items-center justify-between text-xs text-[#808080]">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={ep.downloadable}
                          onChange={(e) =>
                            handleEpisodeChange(idx, 'downloadable', e.target.checked)
                          }
                          className="w-3.5 h-3.5 accent-[#E50914]"
                        />
                        <span className="text-[#ccc] text-xs">Allow users to download this episode</span>
                      </label>

                      {ep.thumbnail && (
                        <div className="flex items-center gap-1.5 text-[11px] text-[#4285F4]">
                          <FaCheck size={10} /> Thumbnail ready
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Bottom Add Episode bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-[#1f1f1f] rounded-xl border border-[#333]">
                <div className="text-xs text-[#808080]">
                  Need more episodes for Season {season}? Click to add:
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleAddEpisodes(1)}
                    className="flex items-center gap-1.5 bg-[#333] hover:bg-[#444] text-white px-3 py-1.5 rounded-lg text-xs font-medium transition"
                  >
                    <FaPlus size={10} /> +1 Episode
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddEpisodes(3)}
                    className="flex items-center gap-1.5 bg-[#333] hover:bg-[#444] text-white px-3 py-1.5 rounded-lg text-xs font-medium transition"
                  >
                    <FaPlus size={10} /> +3 Episodes
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddEpisodes(5)}
                    className="flex items-center gap-1.5 bg-[#E50914]/20 hover:bg-[#E50914]/30 text-[#E50914] border border-[#E50914]/40 px-3 py-1.5 rounded-lg text-xs font-medium transition"
                  >
                    <FaPlus size={10} /> +5 Episodes
                  </button>
                </div>
              </div>
            </div>

            {/* Saving Progress Box (when active) */}
            {loading && savingProgress && (
              <div className="p-5 bg-[#1f1f1f] border border-[#E50914] rounded-xl space-y-3 animate-pulse">
                <div className="flex items-center justify-between text-sm font-semibold">
                  <span className="text-white flex items-center gap-2">
                    <span className="w-4 h-4 border-2 border-[#E50914] border-t-transparent rounded-full animate-spin" />
                    {savingProgress.status}
                  </span>
                  <span className="text-[#E50914]">
                    {savingProgress.current} / {savingProgress.total}
                  </span>
                </div>
                <div className="w-full bg-[#333] rounded-full h-2.5 overflow-hidden">
                  <div
                    className="bg-[#E50914] h-2.5 rounded-full transition-all duration-300"
                    style={{
                      width: `${(savingProgress.current / savingProgress.total) * 100}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {/* Submit Action Button */}
            <div className="pt-4">
              <button
                type="submit"
                disabled={loading || episodes.length === 0}
                className="w-full bg-[#E50914] hover:bg-[#c40812] text-white font-bold py-4 rounded-xl transition shadow-xl text-base flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? (
                  <>
                    <span className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    Saving {episodes.length} Episodes to Season {season}...
                  </>
                ) : (
                  <>
                    <FaPlus /> Save All {episodes.length} Episodes to Season {season}
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </AdminGuard>
  );
}
