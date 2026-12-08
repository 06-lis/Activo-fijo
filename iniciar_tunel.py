import atexit
import os
import re
import shutil
import socket
import subprocess
import sys
import time
import urllib.request

ROOT_DIR = os.path.dirname(os.path.abspath(__file__))
TUNNEL_FILE = os.path.join(ROOT_DIR, "tunnel_url.txt")


def cleanup_tunnel_file():
    try:
        if os.path.exists(TUNNEL_FILE):
            os.remove(TUNNEL_FILE)
    except Exception:
        pass


cleanup_tunnel_file()
atexit.register(cleanup_tunnel_file)

print("=" * 66)
print("  INICIANDO TUNEL PUBLICO HTTPS (CLOUDFLARE) - ACTIVO FIJO UAGRM")
print("=" * 66)


def wait_for_port(host: str, port: int, label: str, timeout_sec: int = 90) -> bool:
    print(f"  Esperando a que {label} (puerto {port}) termine de levantar...")
    deadline = time.time() + timeout_sec
    while time.time() < deadline:
        try:
            with socket.create_connection((host, port), timeout=1.5):
                print(f"  [OK] {label} listo en {host}:{port}")
                return True
        except OSError:
            time.sleep(2)
    print(f"  [Aviso] Tiempo de espera agotado para {label} ({port}), continuando...")
    return False


def ensure_cloudflared() -> str:
    local_bin = os.path.join(ROOT_DIR, "cloudflared.exe" if os.name == "nt" else "cloudflared")
    if os.path.exists(local_bin):
        return local_bin

    in_path = shutil.which("cloudflared")
    if in_path:
        return in_path

    if os.name == "nt":
        url = "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe"
        print("  Descargando cliente oficial Cloudflare Tunnel (solo la primera vez)...")
        try:
            urllib.request.urlretrieve(url, local_bin)
            print("  [OK] cloudflared.exe descargado correctamente.")
            return local_bin
        except Exception as exc:
            print(f"  [Error] No se pudo descargar cloudflared.exe: {exc}")
            sys.exit(1)

    print("  [Error] Instale 'cloudflared' para habilitar el tunel publico HTTPS.")
    sys.exit(1)


wait_for_port("127.0.0.1", 8000, "Backend Django", timeout_sec=60)
wait_for_port("127.0.0.1", 3000, "Frontend React", timeout_sec=120)

cloudflared_bin = ensure_cloudflared()
cmd = [cloudflared_bin, "tunnel", "--protocol", "http2", "--url", "http://127.0.0.1:3000"]
proc = subprocess.Popen(
    cmd,
    stdout=subprocess.PIPE,
    stderr=subprocess.STDOUT,
    text=True,
    encoding="utf-8",
    errors="replace",
)

url_found = False
url_pattern = re.compile(r"https://[a-zA-Z0-9-]+\.trycloudflare\.com")

try:
    for line in proc.stdout:
        sys.stdout.write(line)
        sys.stdout.flush()
        if not url_found:
            match = url_pattern.search(line)
            if match:
                candidate = match.group(0).strip()
                if "api.trycloudflare.com" in candidate or "api.cloudflare.com" in candidate:
                    continue
                url_found = True
                with open(TUNNEL_FILE, "w", encoding="utf-8") as f:
                    f.write(f"{proc.pid}|{candidate}")
                print("\n" + "=" * 66)
                print(f"  [ACTIVO] URL PUBLICA HTTPS PARA CODIGOS QR:")
                print(f"  {candidate}")
                print("  Ya puedes escanear cualquier QR con DATOS MOVILES (4G/5G)")
                print("  o desde otra red distinta a la de tu laptop.")
                print("=" * 66 + "\n")
except KeyboardInterrupt:
    pass
finally:
    cleanup_tunnel_file()
    try:
        proc.terminate()
    except Exception:
        pass
