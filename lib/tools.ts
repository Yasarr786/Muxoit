export type Field = { name: string; label: string; type: "select" | "number"; def: string; options?: { v: string; l: string }[]; min?: number; max?: number; hint?: string };
export type Tool = { id: string; name: string; desc: string; group: "Video" | "Audio"; input: "video" | "audio"; output: "media" | "info"; suffix: string; fields: Field[] };
export type JobDTO = { id: string; name: string; tool: string; status: "queued" | "processing" | "done" | "failed" | "cancelled"; progress: number; outputName: string | null; outputSize: number | null; site: string | null; stage: string | null; error: string | null; result: [string, string][] | null; expired: boolean; createdAt: string };

export const VIDEO_EXT = ["mp4", "mov", "mkv", "webm", "avi", "m4v"];
export const AUDIO_EXT = ["mp3", "wav", "m4a", "aac", "ogg", "opus", "flac"];
export const extsFor = (t: Tool) => (t.input === "video" ? VIDEO_EXT : AUDIO_EXT);

const quality: Field = { name: "quality", label: "Quality", type: "select", def: "medium", options: [{ v: "high", l: "High quality (larger file)" }, { v: "medium", l: "Balanced" }, { v: "low", l: "Smallest file" }] };
const aformat = (list: string[]): Field => ({ name: "format", label: "Output format", type: "select", def: list[0], options: list.map((v) => ({ v, l: v.toUpperCase() })) });
const bitrate: Field = { name: "bitrate", label: "Bitrate", type: "select", def: "192", options: ["64", "96", "128", "192", "256", "320"].map((v) => ({ v, l: `${v} kbps` })) };

export const TOOLS: Tool[] = [
  { id: "compress-video", name: "Compress video", desc: "Shrink file size with H.264, optionally limiting resolution.", group: "Video", input: "video", output: "media", suffix: "compressed", fields: [quality, { name: "height", label: "Max height", type: "select", def: "0", options: [{ v: "0", l: "Keep original" }, { v: "1080", l: "1080p" }, { v: "720", l: "720p" }, { v: "480", l: "480p" }, { v: "360", l: "360p" }] }] },
  { id: "convert-video", name: "Convert video", desc: "Convert between MP4, WebM and MKV.", group: "Video", input: "video", output: "media", suffix: "converted", fields: [{ name: "format", label: "Output format", type: "select", def: "mp4", options: [{ v: "mp4", l: "MP4 (H.264)" }, { v: "webm", l: "WebM (VP9)" }, { v: "mkv", l: "MKV (H.264)" }] }, quality] },
  { id: "trim-video", name: "Trim video", desc: "Cut a clip using start and end times.", group: "Video", input: "video", output: "media", suffix: "trimmed", fields: [{ name: "start", label: "Start (seconds)", type: "number", def: "0", min: 0, max: 86400 }, { name: "end", label: "End (seconds)", type: "number", def: "10", min: 0.1, max: 86400 }, quality] },
  { id: "video-thumbnail", name: "Extract thumbnail", desc: "Save a still frame at any timestamp.", group: "Video", input: "video", output: "media", suffix: "thumbnail", fields: [{ name: "time", label: "Timestamp (seconds)", type: "number", def: "1", min: 0, max: 86400 }, { name: "format", label: "Image format", type: "select", def: "jpg", options: [{ v: "jpg", l: "JPEG" }, { v: "png", l: "PNG" }] }] },
  { id: "video-info", name: "Video info", desc: "Inspect codecs, resolution, duration and bitrate.", group: "Video", input: "video", output: "info", suffix: "info", fields: [] },
  { id: "extract-audio", name: "Extract audio", desc: "Pull the audio track out of a video.", group: "Audio", input: "video", output: "media", suffix: "audio", fields: [aformat(["mp3", "m4a", "ogg", "opus", "wav", "flac"]), bitrate] },
  { id: "convert-audio", name: "Convert audio", desc: "Convert between MP3, M4A, OGG, Opus, WAV and FLAC.", group: "Audio", input: "audio", output: "media", suffix: "converted", fields: [aformat(["mp3", "m4a", "ogg", "opus", "wav", "flac"]), bitrate] },
  { id: "compress-audio", name: "Compress audio", desc: "Reduce audio size with a lossy codec and bitrate.", group: "Audio", input: "audio", output: "media", suffix: "compressed", fields: [aformat(["mp3", "m4a", "ogg", "opus"]), { ...bitrate, def: "96" }] },
  { id: "audio-info", name: "Audio metadata", desc: "Inspect codec, bitrate, sample rate and tags.", group: "Audio", input: "audio", output: "info", suffix: "info", fields: [] },
];
