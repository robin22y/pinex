"""brand.py — read the product's brand values from src/brand.js.

src/brand.js is the single source of truth for the name, domain and URL
(see docs/RENAME.md). Python generators (generate_screener.py) import
this module instead of hard-coding the brand, so a rename needs no edit
here. Only the simple one-line `key: 'value'` fields are read.
"""
from __future__ import annotations

import re
from pathlib import Path

_SRC = Path(__file__).resolve().parent.parent / "src" / "brand.js"
_TEXT = _SRC.read_text(encoding="utf-8")


def _field(key: str) -> str:
    m = re.search(rf"^\s*{key}:\s*'([^']*)'", _TEXT, re.M)
    if not m:
        raise RuntimeError(f"brand.py: could not read `{key}` from {_SRC}")
    return m.group(1)


NAME = _field("name")
DOMAIN = _field("domain")
URL = _field("url")
