"""Rotating log files in the data directory, with secrets redacted."""

from __future__ import annotations

import logging
import re
from logging.handlers import RotatingFileHandler

from .paths import DataPaths

LOG_FILE = "app.log"

_REDACTIONS = [
    # Cookie / Set-Cookie headers or any "cookies:" dump: drop everything after it on the line.
    (re.compile(r"(?i)((?:set-)?cookies?['\"]?\s*[:=]\s*)[^\n]*"), r"\1<redacted>"),
    # name=value pairs for common session/token names, anywhere in a message or URL.
    (re.compile(r"(?i)\b([\w.-]*(?:session|token|auth|sid|jwt|csrf|secret|password|passwd)[\w.-]*)=([^;&\s'\"]+)"),
     r"\1=<redacted>"),
    # Bearer tokens.
    (re.compile(r"(?i)(bearer\s+)[\w.~+/-]+=*"), r"\1<redacted>"),
]


def redact(text: str) -> str:
    for pattern, repl in _REDACTIONS:
        text = pattern.sub(repl, text)
    return text


class RedactingFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        return redact(super().format(record))


def setup_logging(paths: DataPaths, level: int = logging.INFO) -> logging.Handler:
    handler = RotatingFileHandler(paths.logs / LOG_FILE, maxBytes=2_000_000, backupCount=5, encoding="utf-8")
    handler.setFormatter(RedactingFormatter("%(asctime)s %(levelname)s %(name)s: %(message)s"))
    root = logging.getLogger()
    root.setLevel(level)
    # Avoid duplicate handlers if called twice.
    for h in list(root.handlers):
        if isinstance(h, RotatingFileHandler) and getattr(h, "baseFilename", None) == handler.baseFilename:
            root.removeHandler(h)
    root.addHandler(handler)
    logging.getLogger("httpx").setLevel(logging.WARNING)
    return handler
