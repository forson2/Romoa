"""Old name for make_admin, kept so earlier instructions still work:  python -m app.create_admin EMAIL "FULL NAME"."""

from __future__ import annotations

import sys

from .make_admin import main

if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
