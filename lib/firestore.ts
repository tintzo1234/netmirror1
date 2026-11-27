import {
  collection, doc, getDoc, getDocs, addDoc, updateDoc, deleteDoc,
  query, where, orderBy, limit, serverTimestamp, setDoc,
} from 'firebase/firestore';
import { db } from './firebase';

export interface AudioTrack {
  language: string;
  url: string;
  label?: string;
}

export interface Movie {
  id?: string;
  title: string;
  description?: string;
  thumbnail?: string;
  videoUrl: string;
  audioTracks?: AudioTrack[];
  type?: 'movie' | 'series';
  genre?: string;
  year?: number;
  duration?: string;
  rating?: string;
  isDownloadable?: boolean;
  views?: number;
  featured?: boolean;
  createdAt?: any;
}

export interface Episode {
  id?: string;
  movieId: string;
  title: string;
  description?: string;
  season: number;
  episode: number;
  videoUrl: string;
  audioTracks?: AudioTrack[];
  thumbnail?: string;
  duration?: string;
  isDownloadable?: boolean;
  createdAt?: any;
}

// ===== MOVIES =====
export async function getAllMovies(): Promise<Movie[]> {
  try {
    const q = query(collection(db, 'movies'), orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...d.data() } as Movie));
  } catch (err) {
    console.error('Error getting movies:', err);
    // Fallback without orderBy in case index is building
    const snap = await getDocs(collection(db, 'movies'));
    return snap.docs.map(d => ({ id: d.id, ...d.data() } as Movie));
  }
}

export async function getMovieById(id: string): Promise<Movie | null> {
  const snap = await getDoc(doc(db, 'movies', id));
  return snap.exists() ? ({ id: snap.id, ...snap.data() } as Movie) : null;
}

export async function addMovie(data: Partial<Movie>) {
  return addDoc(collection(db, 'movies'), {
    ...data,
    views: 0,
    createdAt: serverTimestamp(),
  });
}

export async function updateMovie(id: string, data: Partial<Movie>) {
  return updateDoc(doc(db, 'movies', id), data);
}

export async function deleteMovie(id: string) {
  return deleteDoc(doc(db, 'movies', id));
}

// ===== EPISODES =====
export async function getEpisodesByMovie(movieId: string): Promise<Episode[]> {
  try {
    const q = query(
      collection(db, 'episodes'),
      where('movieId', '==', movieId),
      orderBy('season', 'asc'),
      orderBy('episode', 'asc')
    );
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...d.data() } as Episode));
  } catch (err) {
    const q = query(collection(db, 'episodes'), where('movieId', '==', movieId));
    const snap = await getDocs(q);
    const list = snap.docs.map(d => ({ id: d.id, ...d.data() } as Episode));
    return list.sort((a, b) => (a.season - b.season) || (a.episode - b.episode));
  }
}

export async function addEpisode(data: Partial<Episode>) {
  return addDoc(collection(db, 'episodes'), {
    ...data,
    createdAt: serverTimestamp(),
  });
}

export async function updateEpisode(id: string, data: Partial<Episode>) {
  return updateDoc(doc(db, 'episodes', id), data);
}

export async function deleteEpisode(id: string) {
  return deleteDoc(doc(db, 'episodes', id));
}

// ===== WATCH HISTORY =====
export async function logWatchHistory(
  userId: string,
  contentId: string,
  contentType: 'movie' | 'episode' | 'series' | string,
  title: string
) {
  const ref = doc(db, 'watchHistory', `${userId}_${contentId}`);
  return setDoc(ref, {
    userId,
    contentId,
    contentType,
    title,
    watchedAt: serverTimestamp(),
  }, { merge: true });
}

export async function getUserWatchHistory(userId: string) {
  const q = query(
    collection(db, 'watchHistory'),
    where('userId', '==', userId),
    orderBy('watchedAt', 'desc'),
    limit(20)
  );
  try {
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  } catch (e) {
    const snap = await getDocs(query(collection(db, 'watchHistory'), where('userId', '==', userId)));
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  }
}

export async function getAllWatchHistory() {
  const q = query(collection(db, 'watchHistory'), orderBy('watchedAt', 'desc'), limit(50));
  try {
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  } catch (e) {
    const snap = await getDocs(collection(db, 'watchHistory'));
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  }
}

// ===== USERS =====
export async function upsertUser(uid: string, data: any) {
  return setDoc(doc(db, 'users', uid), data, { merge: true });
}

export async function getUserProfile(uid: string) {
  const snap = await getDoc(doc(db, 'users', uid));
  return snap.exists() ? snap.data() : null;
}

export async function updateUserRole(uid: string, role: 'user' | 'admin' | 'superadmin') {
  return updateDoc(doc(db, 'users', uid), { role });
}

export async function getAllUsers() {
  const snap = await getDocs(collection(db, 'users'));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}
