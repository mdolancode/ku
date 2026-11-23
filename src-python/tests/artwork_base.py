"""Shared helpers for cover-art tests: tiny images and a localhost image server."""

from __future__ import annotations

import io
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

from PIL import Image

import artwork
import tag_formats
from tests.test_engine_cli import EngineTestCase

FORMATS = (".mp3", ".aiff", ".wav", ".flac", ".m4a")


def make_image(color: tuple[int, int, int], fmt: str = "JPEG", size: int = 300) -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", (size, size), color).save(buffer, fmt)
    return buffer.getvalue()


RED = make_image((200, 30, 30))
BLUE = make_image((30, 30, 200), "PNG")


class ImageServer:
    """Serves fixed bytes on localhost so artwork downloads work offline."""

    def __init__(self, body: bytes) -> None:
        payload = body

        class Handler(BaseHTTPRequestHandler):
            def do_GET(self) -> None:  # noqa: N802
                self.send_response(200)
                self.send_header("Content-Length", str(len(payload)))
                self.end_headers()
                self.wfile.write(payload)

            def log_message(self, *args: object) -> None:
                pass

        self.server = HTTPServer(("127.0.0.1", 0), Handler)
        self.url = f"http://127.0.0.1:{self.server.server_port}/cover.jpg"
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def close(self) -> None:
        self.server.shutdown()
        self.server.server_close()


class ArtworkTestCase(EngineTestCase):
    def serve(self, body: bytes) -> str:
        server = ImageServer(body)
        self.addCleanup(server.close)
        return server.url

    def pictures(self, path: Path) -> list[dict]:
        audio, kind = tag_formats.open_audio(path)
        return artwork.read_pictures(audio, kind)

    def embed(self, path: Path, data: bytes) -> None:
        audio, kind = tag_formats.open_audio(path)
        mime = artwork.sniff_mime(data) or "image/jpeg"
        picture = {"data": data, "mime": mime, "type": 3, "desc": ""}
        tag_formats.apply_and_save(audio, kind, {}, [picture])

    def record(self, path: Path) -> dict:
        tracks = self.engine("scan", {"folder": str(path.parent)})["tracks"]
        return next(t for t in tracks if t["filePath"] == str(path))

    def write_art(self, path: Path, url: str, **extra: object) -> dict:
        return self.engine("write", {"updates": [{"filePath": str(path), "artworkUrl": url, **extra}]})
