#!/usr/bin/env python3
"""
CineFlix Home NAS Media Server (OpenWrt / Raspberry Pi / Linux / Windows)
Zero external dependencies — runs on standard Python 3.8+.

Features:
  - Serves the CineFlix Web UI & PWA on your LAN (e.g. http://192.168.1.1:8090/)
  - Automatically scans a USB hard drive / media directory for movies
    (.mp4, .webm, .mkv, .mov, .m4v) + matching sidecar posters (.jpg/.png/.webp),
    subtitles (.vtt), and optional .cineflix.json metadata
  - Full HTTP 206 Byte-Range streaming (instant seek/scrubbing for multi-GB files)
  - Streaming disk uploads (POST /api/upload) with ~1 MB RAM footprint so even
    routers with modest RAM can accept multi-GB movie uploads smoothly
  - Live disk-space telemetry (GET /api/health) & movie deletion (DELETE /api/movies/<id>)
  - CORS enabled for standalone Android TV APK / PWA clients

Usage:
  python3 cineflix_nas_server.py --media-dir /mnt/sda1/movies --port 8090
"""

import argparse
import hashlib
import json
import mimetypes
import os
import re
import shutil
import sys
import urllib.parse
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

VIDEO_EXTS = {
    '.mp4', '.webm', '.mkv', '.mov', '.m4v',
    '.avi', '.wmv', '.flv', '.ts', '.m2ts', '.mpg', '.mpeg', '.3gp', '.ogv',
}
IMAGE_EXTS = ('.jpg', '.jpeg', '.png', '.webp')
CHUNK_SIZE = 1024 * 1024  # 1 MB streaming buffer

mimetypes.add_type('text/vtt', '.vtt')
mimetypes.add_type('video/x-matroska', '.mkv')
mimetypes.add_type('video/mp4', '.m4v')
mimetypes.add_type('video/x-msvideo', '.avi')
mimetypes.add_type('video/x-ms-wmv', '.wmv')
mimetypes.add_type('video/x-flv', '.flv')
mimetypes.add_type('video/mp2t', '.ts')
mimetypes.add_type('video/mp2t', '.m2ts')
mimetypes.add_type('video/mpeg', '.mpg')
mimetypes.add_type('video/mpeg', '.mpeg')
mimetypes.add_type('video/3gpp', '.3gp')
mimetypes.add_type('application/manifest+json', '.webmanifest')


def sanitize_filename(name: str) -> str:
    """Prevent directory traversal and strip unsafe filesystem characters."""
    base = os.path.basename(name or '').strip()
    base = re.sub(r'[<>:"/\\|?*\x00-\x1f]', '_', base)
    base = re.sub(r'\s+', ' ', base).strip('. ')
    return base or 'uploaded_movie.mp4'


def parse_movie_filename(filename: str):
    stem = Path(filename).stem
    year_match = re.search(r'\b(19\d{2}|20\d{2})\b', stem)
    year = int(year_match.group(1)) if year_match else 2026
    title = re.sub(r'[\(\[\{]?\s*\b(19\d{2}|20\d{2})\b.*', '', stem)
    title = re.sub(
        r'\b(2160p|4k|1080p|720p|480p|bluray|brrip|webrip|web-dl|hdrip|x264|x265|hevc|aac|dts|dd5\.1)\b.*',
        '',
        title,
        flags=re.IGNORECASE,
    )
    title = re.sub(r'[._-]+', ' ', title)
    title = re.sub(r'[\(\[\{]+\s*$', '', title).strip()
    if not title:
        title = re.sub(r'[._-]+', ' ', stem).strip()
    if title == title.lower():
        title = title.title()

    lower = stem.lower()
    if '2160p' in lower or '4k' in lower:
        quality = '4K HDD'
        res = 2160
    elif '1080p' in lower:
        quality = '1080p HDD'
        res = 1080
    elif '720p' in lower:
        quality = '720p HDD'
        res = 720
    else:
        ext_label = Path(filename).suffix.lstrip('.').upper()
        quality = f'HDD · {ext_label}'
        res = 720
    return title, year, quality, res


def movie_id_for_relpath(rel_path: str) -> str:
    digest = hashlib.sha1(rel_path.encode('utf-8')).hexdigest()[:12]
    return f'nas-{digest}'


def scan_media_directory(media_dir: Path):
    """Scan media_dir recursively for video files + sidecar posters, subtitles & metadata."""
    movies = []
    id_to_rel = {}
    if not media_dir.exists():
        return movies, id_to_rel

    for root, dirs, files in os.walk(media_dir):
        # Skip hidden / system folders like .Trash, System Volume Information
        dirs[:] = sorted(d for d in dirs if not d.startswith('.') and d != 'System Volume Information')
        root_path = Path(root)
        file_set = set(files)

        for fname in sorted(files):
            if fname.startswith('.'):
                continue
            fpath = root_path / fname
            ext = fpath.suffix.lower()
            if ext not in VIDEO_EXTS:
                continue

            try:
                stat = fpath.stat()
            except OSError:
                continue

            rel_path = fpath.relative_to(media_dir).as_posix()
            mid = movie_id_for_relpath(rel_path)
            id_to_rel[mid] = rel_path

            title, year, quality_badge, resolution = parse_movie_filename(fname)
            stem = fpath.stem

            # Check sidecar JSON metadata (<stem>.cineflix.json)
            meta = {}
            meta_file = root_path / f'{stem}.cineflix.json'
            if meta_file.is_file():
                try:
                    meta = json.loads(meta_file.read_text(encoding='utf-8'))
                except Exception:
                    meta = {}

            # Check sidecar poster (<stem>.jpg/.png/.webp)
            poster_rel = None
            for img_ext in IMAGE_EXTS:
                candidate = f'{stem}{img_ext}'
                if candidate in file_set:
                    poster_rel = (root_path / candidate).relative_to(media_dir).as_posix()
                    break

            # Check sidecar WebVTT captions (<stem>.vtt or <stem>.en.vtt)
            captions = []
            for f_other in sorted(files):
                if f_other.lower().endswith('.vtt') and f_other.startswith(stem):
                    cap_rel = (root_path / f_other).relative_to(media_dir).as_posix()
                    lang_part = f_other[len(stem):-4].strip('._- ')
                    lang = lang_part[:2].lower() if lang_part else 'en'
                    label = lang_part.upper() if lang_part else 'Subtitles'
                    captions.append({
                        'lang': lang,
                        'label': label,
                        'src': '/media/' + urllib.parse.quote(cap_rel),
                    })

            size_mb = round(stat.st_size / (1024 * 1024), 1)
            encoded_rel = urllib.parse.quote(rel_path)
            stream_url = f'/media/{encoded_rel}'
            poster_url = f'/media/{urllib.parse.quote(poster_rel)}' if poster_rel else ''

            genres = meta.get('genres')
            if not isinstance(genres, list) or not genres:
                folder_name = fpath.parent.name if fpath.parent != media_dir else ''
                genres = [folder_name] if folder_name else ['Router Drive']
            folder_rel = fpath.parent.relative_to(media_dir).as_posix() if fpath.parent != media_dir else ''

            movies.append({
                'id': mid,
                'title': meta.get('title') or title,
                'year': int(meta.get('year') or year),
                'rating': float(meta.get('rating') or 8.5),
                'maturity': meta.get('maturity') or 'NR',
                'type': 'movie',
                'shelf': 'router',
                'isRouterMedia': True,
                'isFeatureLength': size_mb >= 200 or int(meta.get('durationSec') or 0) >= 2400,
                'durationSec': int(meta.get('durationSec') or 5400),
                'qualityBadge': meta.get('qualityBadge') or quality_badge,
                'genres': genres,
                'director': meta.get('director') or 'OpenWrt USB Hard Drive',
                'license': f'Local Router Drive · {size_mb} MB ({ext.lstrip(".").upper()})',
                'fileName': fname,
                'relPath': rel_path,
                'folderPath': folder_rel,
                'fileExt': ext.lstrip('.').lower(),
                'fileSizeMB': size_mb,
                'modifiedAt': int(stat.st_mtime),
                'poster': poster_url,
                'backdrop': poster_url,
                'synopsis': meta.get('synopsis') or (
                    f'Stored on your OpenWrt router hard drive ({rel_path}, {size_mb} MB). '
                    'Streamed over your local LAN with HTTP byte-range seeking.'
                ),
                'cast': meta.get('cast') or ['Home Media Drive'],
                'streams': [{
                    'label': f'{ext.lstrip(".").upper()} · {size_mb} MB',
                    'resolution': resolution,
                    'url': stream_url,
                }],
                'captions': captions,
            })

    # Newest uploaded / modified first
    movies.sort(key=lambda m: m['modifiedAt'], reverse=True)
    return movies, id_to_rel


class CineFlixNASHandler(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def log_message(self, fmt, *args):
        sys.stderr.write(f'[M-Series-NAS] {self.address_string()} - {fmt % args}\n')

    def send_cors_headers(self):
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, HEAD, POST, PUT, DELETE, OPTIONS')
        self.send_header(
            'Access-Control-Allow-Headers',
            'Content-Type, Range, X-File-Name, X-Movie-Title, X-Movie-Year, '
            'X-Movie-Genres, X-Movie-Synopsis, X-Movie-Duration, X-Upload-Kind, X-Target-Stem, Authorization',
        )
        self.send_header('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Accept-Ranges')

    def send_json(self, status_code: int, payload: dict):
        body = json.dumps(payload, ensure_ascii=False).encode('utf-8')
        self.send_response(status_code)
        self.send_cors_headers()
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(HTTPStatus.NO_CONTENT)
        self.send_cors_headers()
        self.send_header('Content-Length', '0')
        self.end_headers()

    def do_HEAD(self):
        self.handle_get_or_head(head_only=True)

    def do_GET(self):
        self.handle_get_or_head(head_only=False)

    def handle_get_or_head(self, head_only: bool):
        parsed = urllib.parse.urlsplit(self.path)
        path = parsed.path

        if path == '/api/health':
            media_dir: Path = self.server.media_dir
            media_dir.mkdir(parents=True, exist_ok=True)
            usage = shutil.disk_usage(media_dir)
            movies, _ = scan_media_directory(media_dir)
            return self.send_json(200, {
                'ok': True,
                'server': 'M-Series-OpenWrt-NAS',
                'version': '1.0',
                'mediaDir': str(media_dir),
                'movieCount': len(movies),
                'uploadSupported': True,
                'diskTotalGB': round(usage.total / (1024 ** 3), 2),
                'diskFreeGB': round(usage.free / (1024 ** 3), 2),
                'diskUsedPct': round((usage.used / usage.total) * 100, 1) if usage.total else 0,
            })

        if path == '/api/movies':
            movies, _ = scan_media_directory(self.server.media_dir)
            return self.send_json(200, {
                'ok': True,
                'count': len(movies),
                'movies': movies,
            })

        if path.startswith('/media/'):
            rel = urllib.parse.unquote(path[len('/media/'):])
            return self.serve_file_with_ranges(self.server.media_dir, rel, head_only=head_only)

        # Otherwise serve CineFlix static Web UI files
        web_rel = 'index.html' if path in ('', '/') else urllib.parse.unquote(path.lstrip('/'))
        return self.serve_file_with_ranges(self.server.web_dir, web_rel, head_only=head_only)

    def serve_file_with_ranges(self, root_dir: Path, rel_path: str, head_only: bool = False):
        try:
            target = (root_dir / rel_path).resolve()
            root_resolved = root_dir.resolve()
            if not str(target).startswith(str(root_resolved)):
                return self.send_json(403, {'ok': False, 'error': 'Forbidden path'})
        except Exception:
            return self.send_json(400, {'ok': False, 'error': 'Invalid path'})

        if target.is_dir():
            target = target / 'index.html'

        if not target.is_file():
            return self.send_json(404, {'ok': False, 'error': 'File not found'})

        file_size = target.stat().st_size
        ctype, _ = mimetypes.guess_type(str(target))
        if not ctype:
            ctype = 'application/octet-stream'
        if ctype.startswith('text/') or ctype in ('application/javascript', 'application/json'):
            ctype += '; charset=utf-8'

        range_header = self.headers.get('Range')
        start = 0
        end = file_size - 1
        status = HTTPStatus.OK

        if range_header and range_header.startswith('bytes='):
            match = re.match(r'bytes=(\d*)-(\d*)', range_header)
            if match:
                s_str, e_str = match.groups()
                if s_str:
                    start = int(s_str)
                    end = int(e_str) if e_str else file_size - 1
                elif e_str:
                    suffix = int(e_str)
                    start = max(0, file_size - suffix)
                    end = file_size - 1

                if start >= file_size or start > end:
                    self.send_response(HTTPStatus.REQUESTED_RANGE_NOT_SATISFIABLE)
                    self.send_cors_headers()
                    self.send_header('Content-Range', f'bytes */{file_size}')
                    self.send_header('Content-Length', '0')
                    self.end_headers()
                    return

                end = min(end, file_size - 1)
                status = HTTPStatus.PARTIAL_CONTENT

        content_length = max(0, end - start + 1)
        self.send_response(status)
        self.send_cors_headers()
        self.send_header('Content-Type', ctype)
        self.send_header('Accept-Ranges', 'bytes')
        self.send_header('Content-Length', str(content_length))
        if status == HTTPStatus.PARTIAL_CONTENT:
            self.send_header('Content-Range', f'bytes {start}-{end}/{file_size}')
        self.end_headers()

        if head_only or content_length == 0:
            return

        try:
            with target.open('rb') as f:
                f.seek(start)
                remaining = content_length
                while remaining > 0:
                    chunk = f.read(min(CHUNK_SIZE, remaining))
                    if not chunk:
                        break
                    self.wfile.write(chunk)
                    remaining -= len(chunk)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def do_POST(self):
        parsed = urllib.parse.urlsplit(self.path)
        if parsed.path != '/api/upload':
            return self.send_json(404, {'ok': False, 'error': 'Unknown endpoint'})

        content_length = int(self.headers.get('Content-Length', '0') or '0')
        if content_length <= 0:
            return self.send_json(400, {'ok': False, 'error': 'Empty upload body'})

        media_dir: Path = self.server.media_dir
        media_dir.mkdir(parents=True, exist_ok=True)

        # Check disk space before writing
        free_bytes = shutil.disk_usage(media_dir).free
        if content_length > free_bytes - (10 * 1024 * 1024):
            return self.send_json(507, {'ok': False, 'error': 'Insufficient free disk space on USB drive'})

        raw_name = urllib.parse.unquote(self.headers.get('X-File-Name', 'uploaded_movie.mp4'))
        upload_kind = self.headers.get('X-Upload-Kind', 'video').lower()
        target_stem = urllib.parse.unquote(self.headers.get('X-Target-Stem', ''))

        safe_name = sanitize_filename(raw_name)
        ext = Path(safe_name).suffix.lower()

        if upload_kind == 'poster':
            if ext not in IMAGE_EXTS:
                ext = '.jpg'
            stem = sanitize_filename(target_stem) if target_stem else Path(safe_name).stem
            dest_name = f'{stem}{ext}'
        elif upload_kind == 'subtitle':
            stem = sanitize_filename(target_stem) if target_stem else Path(safe_name).stem
            dest_name = f'{stem}.vtt'
        else:
            if ext not in VIDEO_EXTS:
                return self.send_json(400, {'ok': False, 'error': f'Unsupported video extension: {ext}'})
            dest_name = safe_name

        dest_path = media_dir / dest_name
        tmp_path = media_dir / f'.uploading_{dest_name}.part'

        try:
            remaining = content_length
            with tmp_path.open('wb') as out:
                while remaining > 0:
                    chunk = self.rfile.read(min(CHUNK_SIZE, remaining))
                    if not chunk:
                        break
                    out.write(chunk)
                    remaining -= len(chunk)

            if remaining != 0:
                tmp_path.unlink(missing_ok=True)
                return self.send_json(400, {'ok': False, 'error': 'Upload interrupted before completion'})

            tmp_path.replace(dest_path)
        except Exception as e:
            tmp_path.unlink(missing_ok=True)
            return self.send_json(500, {'ok': False, 'error': f'Failed to save file: {e}'})

        # Write optional sidecar metadata for video uploads
        if upload_kind == 'video':
            meta = {}
            title_h = urllib.parse.unquote(self.headers.get('X-Movie-Title', '')).strip()
            year_h = self.headers.get('X-Movie-Year', '').strip()
            genres_h = urllib.parse.unquote(self.headers.get('X-Movie-Genres', '')).strip()
            synopsis_h = urllib.parse.unquote(self.headers.get('X-Movie-Synopsis', '')).strip()
            dur_h = self.headers.get('X-Movie-Duration', '').strip()

            if title_h:
                meta['title'] = title_h
            if year_h.isdigit():
                meta['year'] = int(year_h)
            if genres_h:
                meta['genres'] = [g.strip() for g in genres_h.split(',') if g.strip()]
            if synopsis_h:
                meta['synopsis'] = synopsis_h
            if dur_h.isdigit() and int(dur_h) > 0:
                meta['durationSec'] = int(dur_h)

            if meta:
                meta_path = media_dir / f'{dest_path.stem}.cineflix.json'
                meta_path.write_text(json.dumps(meta, indent=2), encoding='utf-8')

        rel_path = dest_path.relative_to(media_dir).as_posix()
        return self.send_json(201, {
            'ok': True,
            'kind': upload_kind,
            'fileName': dest_name,
            'stem': dest_path.stem,
            'id': movie_id_for_relpath(rel_path),
            'sizeBytes': dest_path.stat().st_size,
        })

    def do_DELETE(self):
        parsed = urllib.parse.urlsplit(self.path)
        if parsed.path == '/api/folders':
            params = urllib.parse.parse_qs(parsed.query)
            folder_rel = urllib.parse.unquote(params.get('path', [''])[0]).strip().strip('/')
            if not folder_rel:
                return self.send_json(400, {'ok': False, 'error': 'Folder path is required'})

            root_resolved = self.server.media_dir.resolve()
            try:
                target = (root_resolved / folder_rel).resolve()
                is_inside = os.path.commonpath([str(root_resolved), str(target)]) == str(root_resolved)
            except Exception:
                return self.send_json(400, {'ok': False, 'error': 'Invalid folder path'})

            if target == root_resolved or not is_inside:
                return self.send_json(403, {'ok': False, 'error': 'Forbidden folder path'})
            if not target.is_dir():
                return self.send_json(404, {'ok': False, 'error': 'Folder not found on drive'})

            try:
                shutil.rmtree(target)
            except Exception as e:
                return self.send_json(500, {'ok': False, 'error': f'Failed to delete folder: {e}'})

            return self.send_json(200, {'ok': True, 'folderPath': folder_rel})

        if not parsed.path.startswith('/api/movies/'):
            return self.send_json(404, {'ok': False, 'error': 'Unknown endpoint'})

        movie_id = urllib.parse.unquote(parsed.path[len('/api/movies/'):]).strip()
        movies, id_to_rel = scan_media_directory(self.server.media_dir)
        rel = id_to_rel.get(movie_id)
        if not rel:
            return self.send_json(404, {'ok': False, 'error': 'Movie not found on drive'})

        target = (self.server.media_dir / rel).resolve()
        if not str(target).startswith(str(self.server.media_dir.resolve())):
            return self.send_json(403, {'ok': False, 'error': 'Forbidden'})

        removed = []
        if target.is_file():
            target.unlink()
            removed.append(target.name)

        # Clean up matching sidecar metadata, poster & subtitles
        stem = target.stem
        for ext in ('.cineflix.json', '.vtt', *IMAGE_EXTS):
            sidecar = target.parent / f'{stem}{ext}'
            if sidecar.is_file():
                sidecar.unlink()
                removed.append(sidecar.name)

        return self.send_json(200, {'ok': True, 'id': movie_id, 'removed': removed})


def main():
    parser = argparse.ArgumentParser(description='M-Series OpenWrt / Home NAS Media Server')
    parser.add_argument(
        '--media-dir',
        default=os.environ.get('MSERIES_MEDIA_DIR', '/mnt/sda1/movies'),
        help='Directory on your USB hard drive where movies are stored (default: /mnt/sda1/movies)',
    )
    parser.add_argument(
        '--web-dir',
        default=str(Path(__file__).resolve().parent.parent),
        help='Directory containing M-Series index.html, css/, js/, assets/',
    )
    parser.add_argument('--host', default='0.0.0.0', help='Bind address (default: 0.0.0.0)')
    parser.add_argument('--port', type=int, default=8090, help='HTTP port (default: 8090)')
    args = parser.parse_args()

    media_dir = Path(args.media_dir).expanduser().resolve()
    web_dir = Path(args.web_dir).expanduser().resolve()
    media_dir.mkdir(parents=True, exist_ok=True)

    server = ThreadingHTTPServer((args.host, args.port), CineFlixNASHandler)
    server.media_dir = media_dir
    server.web_dir = web_dir

    print(f'M-Series NAS Server listening on http://{args.host}:{args.port}/')
    print(f'  Web UI directory : {web_dir}')
    print(f'  Movies drive dir : {media_dir}')
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print('\nShutting down M-Series NAS Server.')
        server.server_close()


if __name__ == '__main__':
    main()
