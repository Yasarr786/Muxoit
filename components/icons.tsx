import { Image as ImageIcon, Info, Minimize2, Music, Repeat, Scissors, type LucideIcon } from "lucide-react";
export const ICONS: Record<string, LucideIcon> = {
  "compress-video": Minimize2, "convert-video": Repeat, "trim-video": Scissors, "video-thumbnail": ImageIcon, "video-info": Info,
  "extract-audio": Music, "convert-audio": Repeat, "compress-audio": Minimize2, "audio-info": Info,
};
