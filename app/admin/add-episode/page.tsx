'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getAllMovies, addEpisode, Movie, AudioTrack } from '@/lib/firestore';
import AdminGuard from '@/components/AdminGuard';
import Link from 'next/link';
import { toast } from 'react-hot-toast';
import { FiArrowLeft, FiPlus, FiTrash2, FiLayers, FiGlobe } from 'react-icons/fi';

const COMMON_LANGUAGES = [
  'Hindi',
  'English',
  'Tamil',
  'Telugu',
  'Malayalam',
  'Kannada',
  'Bengali',
  'Punjabi',
  'Spanish',
  'French',
  'German',
  'Japanese',
  'Korean',
  'Other',
];

export default function AddEpisodePage() {
  const router = useRouter();
  const [seriesList, setSeriesList] = useState<Movie[]>([]);
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);

  const [formData, setFormData] = useState({
    movieId: '',
    title: '',
    description: '',
    season: 1,
    episode: 1,
    videoUrl: '',
    duration: '',
    isDownloadable: true,
  });

  const [audioTracks, setAudioTracks] = useState<AudioTrack[]>([
    { language: 'Hindi', url: '', label: 'Default' },
  ]);

  useEffect(() => {
    async function loadSeries() {
      try {
        setFetching(true);
        const movies = await getAllMovies();
        const seriesOnly = movies.filter((m) => m.type === 'series');
        setSeriesList(seriesOnly);
        if (seriesOnly.length > 0) {
          setFormData((prev) => ({ ...prev, movieId: seriesOnly[0].id || '' }));
        }
      } catch (err) {
        toast.error('Failed to load series list');
      } finally {
        setFetching(false);
      }
    }
    loadSeries();
  }, []);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    if (type === 'checkbox') {
      const checked = (e.target as HTMLInputElement).checked;
      setFormData((prev) => ({ ...prev, [name]: checked }));
    } else {
      setFormData((prev) => ({ ...prev, [name]: value }));
    }
  };

  const handleAddAudioTrack = () => {
    setAudioTracks((prev) => [...prev, { language: 'English', url: '', label: '' }]);
  };

  const handleRemoveAudioTrack = (index: number) => {
    setAudioTracks((prev) => prev.filter((_, i) => i !== index));
  };

  const handleAudioTrackChange = (index: number, field: keyof AudioTrack, val: string) => {
    setAudioTracks((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: val };
      return updated;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.movieId) {
      toast.error('Please select a Series');
      return;
    }
    if (!formData.title.trim()) {
      toast.error('Episode title is required');
      return;
    }

    const validTracks = audioTracks.filter((t) => t.url.trim() !== '');
    const mainVideoUrl = formData.videoUrl.trim() || (validTracks[0] ? validTracks[0].url : '');

    if (!mainVideoUrl) {
      toast.error('Please provide a Video URL or Audio Track link');
      return;
    }

    try {
      setLoading(true);
      await addEpisode({
        movieId: formData.movieId,
        title: formData.title,
        description: formData.description,
        season: Number(formData.season) || 1,
        episode: Number(formData.episode) || 1,
        videoUrl: mainVideoUrl,
        audioTracks: validTracks,
        duration: formData.duration,
        isDownloadable: formData.isDownloadable,
      });
      toast.success('Episode added successfully!');
      router.push('/admin');
    } catch (err: any) {
      toast.error(err.message || 'Failed to add episode');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AdminGuard>
      <div className="min-h-screen bg-[#202124] text-white p-4 sm:p-8">
        <div className="max-w-4xl mx-auto">
          {/* Header */}
          <div className="flex items-center justify-between mb-8 pb-4 border-b border-[#3c4043]">
            <div className="flex items-center gap-3">
              <Link
                href="/admin"
                className="p-2 rounded-full hover:bg-[#303134] text-[#9aa0a6] hover:text-white transition"
              >
                <FiArrowLeft className="w-5 h-5" />
              </Link>
              <div>
                <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
                  <FiLayers className="text-[#4285F4]" /> Add Episode to Series
                </h1>
                <p className="text-xs sm:text-sm text-[#9aa0a6]">
                  Attach new episode with season number and multiple audio tracks
                </p>
              </div>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Series & Season Selection */}
            <div className="p-6 bg-[#303134] rounded-2xl border border-[#3c4043] space-y-4">
              <h2 className="text-base font-semibold text-[#8ab4f8]">1. Select Series & Episode Info</h2>

              <div>
                <label className="block text-xs font-medium text-[#9aa0a6] mb-1">Select Web Series *</label>
                {fetching ? (
                  <p className="text-xs text-[#9aa0a6] animate-pulse">Loading series list...</p>
                ) : seriesList.length === 0 ? (
                  <p className="text-xs text-[#ea4335]">
                    No TV / Web series found! Please add a content with type &quot;TV / Web Series&quot; first in Add Movie page.
                  </p>
                ) : (
                  <select
                    name="movieId"
                    value={formData.movieId}
                    onChange={handleInputChange}
                    required
                    className="w-full px-3.5 py-2.5 bg-[#202124] border border-[#5f6368] rounded-xl text-white text-sm focus:border-[#4285F4] focus:outline-none"
                  >
                    {seriesList.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title} ({s.year || 'Series'})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#9aa0a6] mb-1">Season #</label>
                  <input
                    type="number"
                    name="season"
                    min={1}
                    value={formData.season}
                    onChange={handleInputChange}
                    className="w-full px-3.5 py-2.5 bg-[#202124] border border-[#5f6368] rounded-xl text-white text-sm focus:border-[#4285F4] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#9aa0a6] mb-1">Episode #</label>
                  <input
                    type="number"
                    name="episode"
                    min={1}
                    value={formData.episode}
                    onChange={handleInputChange}
                    className="w-full px-3.5 py-2.5 bg-[#202124] border border-[#5f6368] rounded-xl text-white text-sm focus:border-[#4285F4] focus:outline-none"
                  />
                </div>

                <div className="col-span-2">
                  <label className="block text-xs font-medium text-[#9aa0a6] mb-1">Episode Title *</label>
                  <input
                    type="text"
                    name="title"
                    value={formData.title}
                    onChange={handleInputChange}
                    placeholder="e.g. Chapter 1: The Vanishing"
                    required
                    className="w-full px-3.5 py-2.5 bg-[#202124] border border-[#5f6368] rounded-xl text-white text-sm focus:border-[#4285F4] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#9aa0a6] mb-1">Duration</label>
                  <input
                    type="text"
                    name="duration"
                    value={formData.duration}
                    onChange={handleInputChange}
                    placeholder="e.g. 48m"
                    className="w-full px-3.5 py-2.5 bg-[#202124] border border-[#5f6368] rounded-xl text-white text-sm focus:border-[#4285F4] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#9aa0a6] mb-1">Episode Synopsis</label>
                  <input
                    type="text"
                    name="description"
                    value={formData.description}
                    onChange={handleInputChange}
                    placeholder="Short episode summary..."
                    className="w-full px-3.5 py-2.5 bg-[#202124] border border-[#5f6368] rounded-xl text-white text-sm focus:border-[#4285F4] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Audio Tracks for this Episode */}
            <div className="p-6 bg-[#303134] rounded-2xl border border-[#3c4043] space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-[#8ab4f8] flex items-center gap-2">
                    <FiGlobe /> 2. Episode Video & Multi-Language Audio
                  </h2>
                  <p className="text-xs text-[#9aa0a6] mt-0.5">
                    Provide Google Drive link or video URL for each language version of this episode
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAddAudioTrack}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-[#4285F4] hover:bg-[#3367d6] text-white text-xs font-medium rounded-xl transition"
                >
                  <FiPlus /> Add Audio Track
                </button>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#9aa0a6] mb-1">
                  Default Episode Video URL (Google Drive / MP4)
                </label>
                <input
                  type="url"
                  name="videoUrl"
                  value={formData.videoUrl}
                  onChange={handleInputChange}
                  placeholder="https://drive.google.com/file/d/.../view"
                  className="w-full px-3.5 py-2.5 bg-[#202124] border border-[#5f6368] rounded-xl text-white text-sm focus:border-[#4285F4] focus:outline-none font-mono"
                />
              </div>

              <div className="space-y-3 pt-2">
                {audioTracks.map((track, index) => (
                  <div
                    key={index}
                    className="p-3.5 bg-[#202124] rounded-xl border border-[#3c4043] flex flex-col sm:flex-row items-center gap-3"
                  >
                    <div className="w-full sm:w-44">
                      <label className="block text-[11px] text-[#9aa0a6] mb-1">Language</label>
                      <select
                        value={track.language}
                        onChange={(e) => handleAudioTrackChange(index, 'language', e.target.value)}
                        className="w-full px-3 py-2 bg-[#303134] border border-[#5f6368] rounded-lg text-white text-xs focus:border-[#4285F4] focus:outline-none"
                      >
                        {COMMON_LANGUAGES.map((lang) => (
                          <option key={lang} value={lang}>
                            {lang}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex-1 w-full">
                      <label className="block text-[11px] text-[#9aa0a6] mb-1">Video URL for this Language</label>
                      <input
                        type="url"
                        value={track.url}
                        onChange={(e) => handleAudioTrackChange(index, 'url', e.target.value)}
                        placeholder="https://drive.google.com/file/d/..."
                        className="w-full px-3 py-2 bg-[#303134] border border-[#5f6368] rounded-lg text-white text-xs focus:border-[#4285F4] focus:outline-none font-mono"
                      />
                    </div>

                    <div className="w-full sm:w-32">
                      <label className="block text-[11px] text-[#9aa0a6] mb-1">Label</label>
                      <input
                        type="text"
                        value={track.label || ''}
                        onChange={(e) => handleAudioTrackChange(index, 'label', e.target.value)}
                        placeholder="e.g. Hindi Dubbed"
                        className="w-full px-3 py-2 bg-[#303134] border border-[#5f6368] rounded-lg text-white text-xs focus:border-[#4285F4] focus:outline-none"
                      />
                    </div>

                    <div className="pt-4 sm:pt-4 self-end sm:self-auto">
                      <button
                        type="button"
                        onClick={() => handleRemoveAudioTrack(index)}
                        className="p-2 text-[#ea4335] hover:bg-[#ea4335]/10 rounded-lg transition"
                      >
                        <FiTrash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Options */}
            <div className="p-6 bg-[#303134] rounded-2xl border border-[#3c4043] flex items-center">
              <label className="flex items-center gap-2 cursor-pointer text-sm">
                <input
                  type="checkbox"
                  name="isDownloadable"
                  checked={formData.isDownloadable}
                  onChange={handleInputChange}
                  className="w-4 h-4 rounded text-[#4285F4] bg-[#202124] border-[#5f6368]"
                />
                <span>Allow Users to Download this Episode</span>
              </label>
            </div>

            {/* Submit */}
            <div className="flex justify-end gap-3 pt-4">
              <Link
                href="/admin"
                className="px-5 py-2.5 rounded-xl border border-[#5f6368] text-sm text-[#e8eaed] hover:bg-[#303134] transition"
              >
                Cancel
              </Link>
              <button
                type="submit"
                disabled={loading || seriesList.length === 0}
                className="px-6 py-2.5 rounded-xl bg-[#4285F4] hover:bg-[#3367d6] text-white text-sm font-semibold transition disabled:opacity-50"
              >
                {loading ? 'Adding Episode...' : 'Add Episode'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </AdminGuard>
  );
}
