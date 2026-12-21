"""Attach an existing LDEM_256 directory to the portable or compiled LUNAR viewer."""
from pathlib import Path
import argparse
import os
import subprocess
import sys

ROOT = Path(__file__).resolve().parent.parent


def pick(title="Choose your existing LUNAR science folder or 256ppd folder"):
    """Interactive only when no data folder was specified. Never scan other drives."""
    try:
        import tkinter as tk
        from tkinter import filedialog
        popup = tk.Tk()
        popup.withdraw()
        try:
            return filedialog.askdirectory(title=title,
                                           parent=popup, mustexist=True)
        finally:
            popup.destroy()
    except (ImportError, RuntimeError, OSError) as exc:
        print("Folder picker unavailable.", exc)
    except Exception as exc:
        if exc.__class__.__name__ != "TclError":
            raise
        print("Graphical display unavailable.")
    return input(title+" (empty to exit) > ").strip().strip('"')


def run():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--data', help='Science root or directory with all four PDS IMG files')
    parser.add_argument('--port', type=int, default=0)
    parser.add_argument('--no-browser', action='store_true')
    parser.add_argument('--check-only', action='store_true')
    args = parser.parse_args()
    if sys.version_info < (3,10) or sys.maxsize <= 2**32:
        sys.exit("Use 64-bit Python 3.10 or newer.")
    try:
        import numpy  # noqa: F401
    except ImportError:
        sys.exit(f'NumPy is required. Install it with "{sys.executable}" -m pip install numpy')
    site = ROOT if (ROOT/'viewer/catalog.js').is_file() else ROOT/'frontend/dist'
    if not args.check_only and not (site/'index.html').is_file():
        sys.exit("Use the extracted Portable ZIP or build the source with npm ci --prefix frontend and npm run build --prefix frontend.")
    folder = args.data or os.environ.get('LUNAR_LOLA_DATA') or pick()
    if not folder:
        print("Cancelled. No data changed.")
        return 0
    command = [sys.executable, '-B', str(ROOT/'tools/lola_tiles/lola.py'),
               'check' if args.check_only else 'serve','--data',folder]
    if not args.check_only:
        command.extend(['--site', str(site),'--port',str(args.port)])
        if not args.no_browser:
            command.append('--open')
    print("Checking the four local images. No downloads or writes to your grid.",flush=True)
    return subprocess.call(command)


if __name__ == '__main__':
    try:
        sys.exit(run())
    except KeyboardInterrupt:
        print("Server stopped.")
