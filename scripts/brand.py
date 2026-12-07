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


def _block(key: str) -> str:
    """The body of a one-level object field, e.g. `accent: { … }`."""
    m = re.search(rf"^\s*{key}:\s*\{{(.*?)\}}", _TEXT, re.M | re.S)
    if not m:
        raise RuntimeError(f"brand.py: could not read `{key}` from {_SRC}")
    return m.group(1)


def _sub(block: str, key: str) -> str:
    m = re.search(rf"\b{key}:\s*'([^']*)'", block)
    if not m:
        raise RuntimeError(f"brand.py: could not read `{key}` from {_SRC}")
    return m.group(1)


_WORDMARK = _block("wordmark")
_ACCENT = _block("accent")
# Same casing as the static pages draw it: first letter upper-case.
_lead = _sub(_WORDMARK, "lead")
WORDMARK_LEAD = _lead[:1].upper() + _lead[1:]
WORDMARK_ACCENT = _sub(_WORDMARK, "accent")
ACCENT_LIGHT = _sub(_ACCENT, "light")
ACCENT_ON_LIGHT = _sub(_ACCENT, "onLight")
ACCENT_DARK = _sub(_ACCENT, "dark")
ACCENT_ON_DARK = _sub(_ACCENT, "onDark")
THEME_COLOR = _field("themeColor")
# localStorage prefix — never changes on a rename (see brand.js).
STORAGE_PREFIX = _field("storagePrefix")
