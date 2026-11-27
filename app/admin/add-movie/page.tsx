'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { addMovie, AudioTrack } from '@/lib/firestore';
import AdminGuard from '@/components/AdminGuard';
import Link from 'next/link';
import { toast } from 'react-hot-toast';
import { FiArrowLeft, FiPlus, FiTrash2, FiUpload, FiFilm, FiGlobe } from 'react-icons/fi';

const COMMON_LANGUAGES = [
  'Hindi',
  'English',
  'Tamil',
  'Telugu',
  'Malayalam',
  'Kannada',
  'Bengali',
  'Punjabi',
  'Marathi',
  'Gujarati',
  'Spanish',
  'French',
  'German',
  'Japanese',
  'Korean',
  'Other',
];

export default function AddMoviePage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  const [formData, setFormData] = useState({
    title: '',
    description: '',
    thumbnail: '',
    videoUrl: '',
    type: 'movie' as 'movie' | 'series',
    genre: 'Action',
    year: new Date().getFullYear(),
    duration: '',
    rating: 'PG-13',
    isDownloadable: true,
    featured: false,
  });

  const [audioTracks, setAudioTracks] = useState<AudioTrack[]>([
    { language: 'Hindi', url: '', label: 'Default' },
  ]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    if (type === 'checkbox') {
      const checked = (e.target as HTMLInputElement).checked;
      setFormData((prev) => ({ ...prev, [name]: checked }));
    } else {
      setFormData((prev) => ({ ...prev, [name]: value }));
    }
  };

  // Thumbnail file upload (converts to Base64)
  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      toast.error('Image size should be less than 2MB');
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      setFormData((prev) => ({ ...prev, thumbnail: reader.result as string }));
      toast.success('Thumbnail uploaded!');
    };
    reader.readAsDataURL(file);
  };

  // Audio track row helpers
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
    if (!formData.title.trim()) {
      toast.error('Title is required');
      return;
    }

    // Filter valid audio tracks
    const validAudioTracks = audioTracks.filter((t) => t.url.trim() !== '');

    // Default videoUrl fallback to first audio track if videoUrl is empty
    const mainVideoUrl = formData.videoUrl.trim() || (validAudioTracks[0] ? validAudioTracks[0].url : '');

    if (!mainVideoUrl) {
      toast.error('Please provide at least one Video URL or Audio Track link');
      return;
    }

    try {
      setLoading(true);
      await addMovie({
        ...formData,
        videoUrl: mainVideoUrl,
        audioTracks: validAudioTracks,
        year: Number(formData.year) || new Date().getFullYear(),
      });
      toast.success('Movie/Series added successfully!');
      router.push('/admin');
    } catch (err: any) {
      console.error('Error adding movie:', err);
      toast.error(err.message || 'Failed to add content');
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
                  <FiFilm className="text-[#4285F4]" /> Add Movie or Series
                </h1>
                <p className="text-xs sm:text-sm text-[#9aa0a6]">
                  Configure video links, multi-language audio tracks, and details
                </p>
              </div>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Basic Information Section */}
            <div className="p-6 bg-[#303134] rounded-2xl border border-[#3c4043] space-y-4">
              <h2 className="text-base font-semibold text-[#8ab4f8]">1. General Information</h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#9aa0a6] mb-1">Title *</label>
                  <input
                    type="text"
                    name="title"
                    value={formData.title}
                    onChange={handleInputChange}
                    placeholder="e.g. Inception, Stranger Things"
                    required
                    className="w-full px-3.5 py-2.5 bg-[#202124] border border-[#5f6368] rounded-xl text-white text-sm focus:border-[#4285F4] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#9aa0a6] mb-1">Type</label>
                  <select
                    name="type"
                    value={formData.type}
                    onChange={handleInputChange}
                    className="w-full px-3.5 py-2.5 bg-[#202124] border border-[#5f6368] rounded-xl text-white text-sm focus:border-[#4285F4] focus:outline-none"
                  >
                    <option value="movie">Movie</option>
                    <option value="series">TV / Web Series</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#9aa0a6] mb-1">Description</label>
                <textarea
                  name="description"
                  value={formData.description}
                  onChange={handleInputChange}
                  rows={3}
                  placeholder="Plot summary, synopsis..."
                  className="w-full px-3.5 py-2.5 bg-[#202124] border border-[#5f6368] rounded-xl text-white text-sm focus:border-[#4285F4] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#9aa0a6] mb-1">Genre</label>
                  <input
                    type="text"
                    name="genre"
                    value={formData.genre}
                    onChange={handleInputChange}
                    placeholder="Action, Sci-Fi..."
                    className="w-full px-3.5 py-2.5 bg-[#202124] border border-[#5f6368] rounded-xl text-white text-sm focus:border-[#4285F4] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#9aa0a6] mb-1">Release Year</label>
                  <input
                    type="number"
                    name="year"
                    value={formData.year}
                    onChange={handleInputChange}
                    className="w-full px-3.5 py-2.5 bg-[#202124] border border-[#5f6368] rounded-xl text-white text-sm focus:border-[#4285F4] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#9aa0a6] mb-1">Duration</label>
                  <input
                    type="text"
                    name="duration"
                    value={formData.duration}
                    onChange={handleInputChange}
                    placeholder="2h 28m"
                    className="w-full px-3.5 py-2.5 bg-[#202124] border border-[#5f6368] rounded-xl text-white text-sm focus:border-[#4285F4] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#9aa0a6] mb-1">Rating</label>
                  <input
                    type="text"
                    name="rating"
                    value={formData.rating}
                    onChange={handleInputChange}
                    placeholder="PG-13, 18+, TV-MA"
                    className="w-full px-3.5 py-2.5 bg-[#202124] border border-[#5f6368] rounded-xl text-white text-sm focus:border-[#4285F4] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Thumbnail Upload / URL */}
            <div className="p-6 bg-[#303134] rounded-2xl border border-[#3c4043] space-y-4">
              <h2 className="text-base font-semibold text-[#8ab4f8]">2. Thumbnail Image</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                <div>
                  <label className="block text-xs font-medium text-[#9aa0a6] mb-2">
                    Upload from Device (Free, stored in database)
                  </label>
                  <label className="flex items-center justify-center gap-2 px-4 py-3 border-2 border-dashed border-[#5f6368] hover:border-[#4285F4] rounded-xl cursor-pointer bg-[#202124] text-xs text-[#9aa0a6] hover:text-white transition">
                    <FiUpload className="w-4 h-4 text-[#4285F4]" />
                    <span>Choose image file</span>
                    <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
                  </label>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#9aa0a6] mb-2">
                    Or Enter Image URL
                  </label>
                  <input
                    type="url"
                    name="thumbnail"
                    value={formData.thumbnail}
                    onChange={handleInputChange}
                    placeholder="https://...jpg"
                    className="w-full px-3.5 py-2.5 bg-[#202124] border border-[#5f6368] rounded-xl text-white text-sm focus:border-[#4285F4] focus:outline-none"
                  />
                </div>
              </div>

              {formData.thumbnail && (
                <div className="mt-2 flex items-center gap-4">
                  <span className="text-xs text-[#9aa0a6]">Preview:</span>
                  <img
                    src={formData.thumbnail}
                    alt="Preview"
                    className="w-24 h-14 object-cover rounded-lg border border-[#5f6368]"
                  />
                </div>
              )}
            </div>

            {/* MULTI-AUDIO TRACK CONFIGURATION SECTION */}
            <div className="p-6 bg-[#303134] rounded-2xl border border-[#3c4043] space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-[#8ab4f8] flex items-center gap-2">
                    <FiGlobe /> 3. Video & Multi-Language Audio Tracks
                  </h2>
                  <p className="text-xs text-[#9aa0a6] mt-0.5">
                    Add Google Drive share links or direct video URLs for each language track (Hindi, English, etc.)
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

              {/* Default Main Video URL */}
              <div>
                <label className="block text-xs font-medium text-[#9aa0a6] mb-1">
                  Default / Primary Video URL (Google Drive / MP4)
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

              {/* Dynamic Audio Tracks Rows */}
              <div className="space-y-3 pt-2">
                <span className="text-xs font-semibold text-[#e8eaed] uppercase tracking-wider">
                  Configured Audio Language Tracks:
                </span>

                {audioTracks.map((track, index) => (
                  <div
                    key={index}
                    className="p-3.5 bg-[#202124] rounded-xl border border-[#3c4043] flex flex-col sm:flex-row items-center gap-3"
                  >
                    {/* Language Selector */}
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

                    {/* Track URL */}
                    <div className="flex-1 w-full">
                      <label className="block text-[11px] text-[#9aa0a6] mb-1">
                        Video / Audio URL for this Language (Google Drive / Direct link)
                      </label>
                      <input
                        type="url"
                        value={track.url}
                        onChange={(e) => handleAudioTrackChange(index, 'url', e.target.value)}
                        placeholder="https://drive.google.com/file/d/... or video.mp4"
                        className="w-full px-3 py-2 bg-[#303134] border border-[#5f6368] rounded-lg text-white text-xs focus:border-[#4285F4] focus:outline-none font-mono"
                      />
                    </div>

                    {/* Optional Label */}
                    <div className="w-full sm:w-32">
                      <label className="block text-[11px] text-[#9aa0a6] mb-1">Label (Optional)</label>
                      <input
                        type="text"
                        value={track.label || ''}
                        onChange={(e) => handleAudioTrackChange(index, 'label', e.target.value)}
                        placeholder="e.g. 5.1 / Dubbed"
                        className="w-full px-3 py-2 bg-[#303134] border border-[#5f6368] rounded-lg text-white text-xs focus:border-[#4285F4] focus:outline-none"
                      />
                    </div>

                    {/* Delete button */}
                    <div className="pt-4 sm:pt-4 self-end sm:self-auto">
                      <button
                        type="button"
                        onClick={() => handleRemoveAudioTrack(index)}
                        className="p-2 text-[#ea4335] hover:bg-[#ea4335]/10 rounded-lg transition"
                        title="Remove Audio Track"
                      >
                        <FiTrash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Options Toggles */}
            <div className="p-6 bg-[#303134] rounded-2xl border border-[#3c4043] flex flex-wrap gap-6 items-center">
              <label className="flex items-center gap-2 cursor-pointer text-sm">
                <input
                  type="checkbox"
                  name="isDownloadable"
                  checked={formData.isDownloadable}
                  onChange={handleInputChange}
                  className="w-4 h-4 rounded text-[#4285F4] bg-[#202124] border-[#5f6368]"
                />
                <span>Allow Users to Download</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer text-sm">
                <input
                  type="checkbox"
                  name="featured"
                  checked={formData.featured}
                  onChange={handleInputChange}
                  className="w-4 h-4 rounded text-[#4285F4] bg-[#202124] border-[#5f6368]"
                />
                <span>Feature in Hero Banner</span>
              </label>
            </div>

            {/* Submit Button */}
            <div className="flex justify-end gap-3 pt-4">
              <Link
                href="/admin"
                className="px-5 py-2.5 rounded-xl border border-[#5f6368] text-sm text-[#e8eaed] hover:bg-[#303134] transition"
              >
                Cancel
              </Link>
              <button
                type="submit"
                disabled={loading}
                className="px-6 py-2.5 rounded-xl bg-[#4285F4] hover:bg-[#3367d6] text-white text-sm font-semibold transition disabled:opacity-50"
              >
                {loading ? 'Saving...' : 'Save & Publish'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </AdminGuard>
  );
}
