export type VideoItem = {
  id: string;
  type: "youtube" | "local";
  title: string;
  name?: string;
  description?: string;
  category?: string;
  thumbnail?: string;
  featured?: boolean;
  youtubeId?: string;
  youtubeUrl?: string;
  videoUrl?: string;
  url?: string;
};

/**
 * Permanent Palmyra banner videos.
 *
 * Supabase Storage bucket:
 * original-home-watch-banners
 *
 * Managed manually through VS Code.
 * Never managed through Admin.
 */
export const videos: VideoItem[] = [
  {
    id: "palmyraintro1",
    type: "local",
    title: "Welcome to Palmyra",
    description: "Palmyra Brand",
    thumbnail: "/thumbnails/trending1.jpg",
    featured: true,
  },
  {
    id: "palmyraintro2",
    type: "local",
    title: "Welcome to Palmyra",
    description: "Palmyra Brand",
    thumbnail: "/thumbnails/trending2.jpg",
    featured: true,
  },
  {
    id: "palmyraintro3",
    type: "local",
    title: "Welcome to Palmyra",
    description: "Palmyra Brand",
    thumbnail: "/thumbnails/trending3.jpg",
    featured: true,
  },
];