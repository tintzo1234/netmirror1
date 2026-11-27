'use client';

import React, { useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { getMovieById, updateMovie, AudioTrack } from '@/lib/firestore';
import AdminGuard from '@/components/AdminGuard';
import Link from 'next/link';
import { toast } from 'react-hot-toast';
import { FiArrowLeft, FiPlus, FiTrash2, FiUpload, FiEdit, FiGlobe } from 'react-icons/fi';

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

export default function EditMoviePage() {
  const router = useRouter();
  const params = useParams();
  const id = params?.id as string;

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [formData, setFormData] = useState({
    title: '',
    description: '',
    thumbnail: '',
    videoUrl: '',
    type: 'movie' as 'movie' | 'series',
    genre: '',
    year: new Date().getFullYear(),
    duration: '',
    rating: 'PG-13',
    isDownloadable: true,
    featured: false,
  });

  const [audioTracks, setAudioTracks] = useState<AudioTrack[]>([]);

  useEffect(() => {
    async function loadMovie() {
      if (!id) return;
      try {
        setLoading(true);
        const data = await getMovieById(id);
        if (!data) {
          toast.error('Movie not found');
          router.push('/admin');
          return;
        }

        setFormData({
          title: data.title || '',
          description: data.description || '',
          thumbnail: data.thumbnail || '',
          videoUrl: data.videoUrl || '',
          type: data.type || 'movie',
          genre: data.genre || '',
          year: data.year || new Date().getFullYear(),
          duration: data.duration || '',
          rating: data.rating || 'PG-13',
          isDownloadable: data.isDownloadable !== false,
          featured: !!data.featured,
        });

        if (data.audioTracks && data.audioTracks.length > 0) {
          setAudioTracks(data.audioTracks);
        } else if (data.videoUrl) {
          setAudioTracks([{ language: 'Hindi', url: data.videoUrl, label: 'Default' }]);
        }
      } catch (err: any) {
        toast.error('Error loading movie');
      } finally {
        setLoading(false);
      }
    }
    loadMovie();
  }, [id, router]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    if (type === 'checkbox') {
      const checked = (e.target as HTMLInputElement).checked;
      setFormData((prev) => ({ ...prev, [name]: checked }));
    } else {
      setFormData((prev) => ({ ...prev, [name]: value }));
    }
  };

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
      toast.success('Thumbnail updated!');
    };
    reader.readAsDataURL(file);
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
    if (!formData.title.trim()) {
      toast.error('Title is required');
      return;
    }

    const validTracks = audioTracks.filter((t) => t.url.trim() !== '');
    const mainVideoUrl = formData.videoUrl.trim() || (validTracks[0] ? validTracks[0].url : '');

    try {
      setSaving(true);
      await updateMovie(id, {
        ...formData,
        videoUrl: mainVideoUrl,
        audioTracks: validTracks,
        year: Number(formData.year) || new Date().getFullYear(),
      });
      toast.success('Movie updated successfully!');
      router.push('/admin');
    } catch (err: any) {
      toast.error(err.message || 'Failed to update content');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#202124] flex items-center justify-center text-white">
        <div className="w-10 h-10 border-4 border-[#4285F4] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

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
                  <FiEdit className="text-[#4285F4]" /> Edit: {formData.title}
                </h1>
                <p className="text-xs sm:text-sm text-[#9aa0a6]">
                  Update movie details, video URLs, and multi-language audio tracks
                </p>
              </div>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">
            {/* General Info */}
            <div className="p-6 bg-[#303134] rounded-2xl border border-[#3c4043] space-y-4">
              <h2 className="text-base font-semibold text-[#8ab4f8]">General Info</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#9aa0a6] mb-1">Title *</label>
                  <input
                    type="text"
                    name="title"
                    value={formData.title}
                    onChange={handleInputChange}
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
                    className="w-full px-3.5 py-2.5 bg-[#202124] border border-[#5f6368] rounded-xl text-white text-sm focus:border-[#4285F4] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#9aa0a6] mb-1">Year</label>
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
                    className="w-full px-3.5 py-2.5 bg-[#202124] border border-[#5f6368] rounded-xl text-white text-sm focus:border-[#4285F4] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Thumbnail */}
            <div className="p-6 bg-[#303134] rounded-2xl border border-[#3c4043] space-y-4">
              <h2 className="text-base font-semibold text-[#8ab4f8]">Thumbnail Image</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                <div>
                  <label className="block text-xs font-medium text-[#9aa0a6] mb-2">Upload New Image</label>
                  <label className="flex items-center justify-center gap-2 px-4 py-3 border-2 border-dashed border-[#5f6368] hover:border-[#4285F4] rounded-xl cursor-pointer bg-[#202124] text-xs text-[#9aa0a6] hover:text-white transition">
                    <FiUpload className="w-4 h-4 text-[#4285F4]" />
                    <span>Choose image file</span>
                    <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
                  </label>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#9aa0a6] mb-2">Or Image URL</label>
                  <input
                    type="url"
                    name="thumbnail"
                    value={formData.thumbnail}
                    onChange={handleInputChange}
                    className="w-full px-3.5 py-2.5 bg-[#202124] border border-[#5f6368] rounded-xl text-white text-sm focus:border-[#4285F4] focus:outline-none"
                  />
                </div>
              </div>

              {formData.thumbnail && (
                <div className="mt-2 flex items-center gap-4">
                  <span className="text-xs text-[#9aa0a6]">Current Preview:</span>
                  <img
                    src={formData.thumbnail}
                    alt="Preview"
                    className="w-24 h-14 object-cover rounded-lg border border-[#5f6368]"
                  />
                </div>
              )}
            </div>

            {/* Audio Tracks */}
            <div className="p-6 bg-[#303134] rounded-2xl border border-[#3c4043] space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-[#8ab4f8] flex items-center gap-2">
                    <FiGlobe /> Video & Multi-Language Audio Tracks
                  </h2>
                  <p className="text-xs text-[#9aa0a6] mt-0.5">
                    Configure Google Drive share links or video URLs for each language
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
                  Default / Primary Video URL
                </label>
                <input
                  type="url"
                  name="videoUrl"
                  value={formData.videoUrl}
                  onChange={handleInputChange}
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
                        placeholder="e.g. 5.1 / Dubbed"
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

            {/* Actions */}
            <div className="flex justify-end gap-3 pt-4">
              <Link
                href="/admin"
                className="px-5 py-2.5 rounded-xl border border-[#5f6368] text-sm text-[#e8eaed] hover:bg-[#303134] transition"
              >
                Cancel
              </Link>
              <button
                type="submit"
                disabled={saving}
                className="px-6 py-2.5 rounded-xl bg-[#4285F4] hover:bg-[#3367d6] text-white text-sm font-semibold transition disabled:opacity-50"
              >
                {saving ? 'Updating...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </AdminGuard>
  );
}
