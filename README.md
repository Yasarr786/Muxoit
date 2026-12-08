# muxoit

Video & audio downloader plus local file tools: Next.js 14, Tailwind, Prisma + SQLite, FFmpeg. No paid services, no Docker.

## Setup (Windows PowerShell)
1. Install Node.js 20+ and FFmpeg: `winget install Gyan.FFmpeg` (restart the terminal), then check `ffmpeg -version` and `ffprobe -version`.
   If FFmpeg is elsewhere, set `FFMPEG_PATH` / `FFPROBE_PATH` in `.env`.
2. `copy .env.example .env`
3. `npm install`
4. `npm run setup` (generates the Prisma client and creates `prisma/dev.db`)
5. `npm run dev` → http://localhost:3000

Production: `npm run build` then `npm start`. Checks: `npm run typecheck`, `npm run lint`.

## Tools
Video: compress (H.264, optional max height), convert (MP4/WebM/MKV), trim, thumbnail (JPG/PNG), info.
Audio: extract from video, convert (MP3/M4A/OGG/Opus/WAV/FLAC), compress, metadata.
Inputs — video: mp4, mov, mkv, webm, avi, m4v; audio: mp3, wav, m4a, aac, ogg, opus, flac.

## Limits (env-configurable)
200 MB upload, 600 s per job, 2 concurrent jobs, outputs deleted after 60 min. Uploads are deleted as soon as processing ends.
Files live in `storage/` (git-ignored). Only job metadata is stored in SQLite.

## Downloader (home page)
Paste a link → muxoit detects the site, reads the real formats with **yt-dlp**, you choose video (available resolutions, MP4/MKV), audio (MP3, M4A, Opus, or the original stream) or thumbnail, and it downloads then converts with FFmpeg. Retrieval (`lib/sources/`) and conversion (`lib/media.ts`) are separate. Add a site by adding an adapter in `lib/sources/index.ts`; other sites work through the generic fallback (set `DISABLE_GENERIC=1` to turn it off).

Only download content you own or are permitted to save; site terms (YouTube, Instagram, LinkedIn) generally forbid otherwise. No cookies or passwords are used, so private, login-only, age-restricted and DRM media fail with an explanation. Instagram and LinkedIn often need a login and may fail. Sites change often: if a site stops working, update yt-dlp.

Install yt-dlp: `winget install yt-dlp.yt-dlp` (restart the terminal; update later with `winget upgrade yt-dlp.yt-dlp`). Recent YouTube support may also need a JavaScript runtime: `winget install DenoLand.Deno`.
Safety: http(s) only, no credentials/odd ports, hosts resolving to private networks are blocked. Known gap: a site that redirects to a private address, or DNS that changes between check and download, isn't caught.

## Notes
- No authentication (local MVP). Job IDs are random UUIDs and act as download links; do not expose the server to the internet as-is.
- The job queue lives in memory: jobs interrupted by a restart are marked failed.
- Upload is read into memory before saving, so very large limits need RAM.

## Troubleshooting
- "FFmpeg is not installed": fix PATH or set `FFMPEG_PATH`.
- Prisma errors / empty history: run `npm run setup` and confirm `.env` exists.
- Port busy: `npm run dev -- -p 3001`.
