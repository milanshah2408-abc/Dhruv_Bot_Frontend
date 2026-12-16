"""Start the local Quant Pilot API and web desk together."""

import os
import signal
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def main() -> None:
    api = subprocess.Popen([sys.executable, "-m", "uvicorn", "backend.main:app",
                            "--host", "127.0.0.1", "--port", "8000"], cwd=ROOT)
    npm = "npm.cmd" if os.name == "nt" else "npm"
    web = subprocess.Popen([npm, "run", "dev", "--", "--host", "127.0.0.1"],
                           cwd=ROOT / "frontend")
    print("\n  QUANT PILOT · DEMO MODE\n  Desk: http://localhost:5173\n  API:  http://localhost:8000/api/health\n  Press Ctrl+C to stop both servers.\n", flush=True)
    try:
        while api.poll() is None and web.poll() is None:
            time.sleep(0.5)
    except KeyboardInterrupt:
        print("\nStopping Quant Pilot…", flush=True)
    finally:
        for process in (web, api):
            if process.poll() is None:
                process.send_signal(signal.SIGTERM)
                try:
                    process.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    process.kill()


if __name__ == "__main__":
    main()
