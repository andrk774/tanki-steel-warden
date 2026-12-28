"""Run the extracted guest game on a local-only web server. Python 3.8+."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import webbrowser
import functools

class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map,
                      ".wasm": "application/wasm", ".js": "application/javascript",
                      ".data": "application/octet-stream", ".glb": "model/gltf-binary",
                      ".webp": "image/webp"}

if __name__ == "__main__":
    site = Path(__file__).resolve().parent / "site"
    if not (site / "index.html").is_file():
        raise SystemExit("Extract the whole ZIP file first.")
    with ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Handler, directory=str(site))) as server:
        url = "http://127.0.0.1:%d/" % server.server_port
        print("Steel Warden v39.0.1 | Ctrl+C to stop |", url, flush=True)
        webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
