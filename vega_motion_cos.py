#!/usr/bin/env python3
"""Upload local files to Tencent Cloud COS (XML API) with only the standard library."""

from datetime import datetime
import hashlib
import hmac
from http.client import HTTPSConnection
import re
from pathlib import Path
import time
from urllib.parse import quote
from uuid import uuid4

import vega_motion_env as env


# 按《WAND-Vega-Motion 生视频调用指南》的素材白名单与单文件上限（1 MB = 1,000,000 字节）
MB = 1_000_000
KINDS = {
    "avatar": {"exts": {".jpg": 10, ".jpeg": 10, ".png": 10, ".webp": 10}},
    "voice": {"exts": {e: 30 for e in (".wav", ".mp3", ".m4a", ".aac", ".ogg", ".opus", ".flac",
                                         ".amr", ".webm", ".mp4", ".mov")}},
    "file": {"exts": {
        **{e: 40 for e in (".ppt", ".pptx", ".pdf", ".doc", ".docx", ".glb", ".gltf", ".fbx", ".obj")},
        **{e: 2 for e in (".txt", ".md")},
        **{e: 10 for e in (".jpg", ".jpeg", ".png", ".webp", ".heic", ".heif", ".bmp", ".gif")},
        **{e: 200 for e in (".mp4", ".mov", ".m4v", ".webm", ".mkv", ".avi", ".flv", ".wmv", ".3gp",
                             ".ts", ".mpg", ".mpeg")},
    }},
}
CONTENT_TYPES = {
    ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp",
    ".gif": "image/gif", ".bmp": "image/bmp", ".heic": "image/heic", ".heif": "image/heif",
    ".mp3": "audio/mpeg", ".wav": "audio/wav", ".m4a": "audio/mp4", ".aac": "audio/aac",
    ".ogg": "audio/ogg", ".opus": "audio/opus", ".flac": "audio/flac", ".amr": "audio/amr",
    ".mp4": "video/mp4", ".mov": "video/quicktime", ".webm": "video/webm", ".m4v": "video/x-m4v",
    ".pdf": "application/pdf", ".txt": "text/plain; charset=utf-8", ".md": "text/markdown; charset=utf-8",
    ".ppt": "application/vnd.ms-powerpoint",
    ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    ".doc": "application/msword",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
}


def _int(value, default):
    try:
        return int(value)
    except (TypeError, ValueError):
        return default


def config():
    cfg = {
        "secret_id": env.get("COS_SECRET_ID", ""),
        "secret_key": env.get("COS_SECRET_KEY", ""),
        "bucket": env.get("COS_BUCKET", ""),
        "region": env.get("COS_REGION", ""),
        "domain": env.get("COS_DOMAIN", "").rstrip("/"),
        "base_path": env.get("COS_BASE_PATH", "").strip("/"),
        # COS_URL_MODE=presign：返回带签名的临时下载链接（私有读存储桶时使用）
        "url_mode": env.get("COS_URL_MODE", "public").lower(),
        "presign_seconds": _int(env.get("COS_PRESIGN_SECONDS"), 86400),
    }
    cfg["host"] = f"{cfg['bucket']}.cos.{cfg['region']}.myqcloud.com"
    return cfg


def missing(cfg=None):
    cfg = cfg or config()
    return [name for name, key in (("COS_SECRET_ID", "secret_id"), ("COS_SECRET_KEY", "secret_key"),
                                   ("COS_BUCKET", "bucket"), ("COS_REGION", "region")) if not cfg[key]]


def _sha1(text):
    return hashlib.sha1(text.encode("utf-8")).hexdigest()


def _hmac(key, text):
    return hmac.new(key.encode("utf-8"), text.encode("utf-8"), hashlib.sha1).hexdigest()


def sign(cfg, method, path, headers=None, params=None, seconds=900, now=None):
    """COS XML API 请求签名，返回 Authorization 参数串。"""
    start = int(now if now is not None else time.time()) - 60
    key_time = f"{start};{start + 60 + seconds}"
    enc = lambda s: quote(str(s), safe="-_.~")
    hdrs = {k.lower(): str(v) for k, v in (headers or {}).items()}
    prms = {k.lower(): str(v) for k, v in (params or {}).items()}
    header_list = ";".join(sorted(enc(k) for k in hdrs))
    param_list = ";".join(sorted(enc(k) for k in prms))
    http_headers = "&".join(f"{enc(k)}={enc(hdrs[k])}" for k in sorted(hdrs, key=enc))
    http_params = "&".join(f"{enc(k)}={enc(prms[k])}" for k in sorted(prms, key=enc))
    http_string = f"{method.lower()}\n{path}\n{http_params}\n{http_headers}\n"
    string_to_sign = f"sha1\n{key_time}\n{_sha1(http_string)}\n"
    signature = _hmac(_hmac(cfg["secret_key"], key_time), string_to_sign)
    return (f"q-sign-algorithm=sha1&q-ak={cfg['secret_id']}&q-sign-time={key_time}"
            f"&q-key-time={key_time}&q-header-list={header_list}&q-url-param-list={param_list}"
            f"&q-signature={signature}")


def check_upload(kind, filename, size):
    """校验类型、后缀与大小，返回小写后缀。"""
    rule = KINDS.get(kind)
    if not rule:
        raise ValueError("上传类型仅支持 avatar、voice、file")
    ext = Path(filename or "").suffix.lower()
    if ext not in rule["exts"]:
        allowed = "、".join(sorted(e.lstrip(".").upper() for e in rule["exts"]))
        raise ValueError(f"不支持的文件类型 {ext or '（无后缀）'}，可选：{allowed}")
    limit = rule["exts"][ext] * MB
    if size <= 0:
        raise ValueError("文件为空")
    if size > limit:
        raise ValueError(f"文件超过 {rule['exts'][ext]} MB 上限")
    return ext


def object_key(cfg, ext):
    parts = [cfg["base_path"], "vega-motion", datetime.now().strftime("%Y%m%d"), uuid4().hex + ext]
    return "/".join(p for p in parts if p)


def object_url(cfg, key):
    path = "/" + quote(key, safe="/-_.~")
    if cfg["url_mode"] == "presign":
        auth = sign(cfg, "get", "/" + key, seconds=cfg["presign_seconds"])
        return f"https://{cfg['host']}{path}?{auth}"
    return (cfg["domain"] or f"https://{cfg['host']}") + path


def upload_stream(stream, size, kind, filename):
    """把长度为 size 的字节流上传到 COS，返回 {url, key, name, size}。"""
    cfg = config()
    lack = missing(cfg)
    if lack:
        raise ValueError("服务端未配置腾讯云 COS，缺少 " + "、".join(lack) + "（见启动终端的配置检查）")
    ext = check_upload(kind, filename, size)
    key = object_key(cfg, ext)
    path = "/" + key
    content_type = CONTENT_TYPES.get(ext, "application/octet-stream")
    signed = {"Content-Length": str(size), "Host": cfg["host"]}
    conn = HTTPSConnection(cfg["host"], timeout=120)
    try:
        conn.putrequest("PUT", quote(path, safe="/-_.~"), skip_host=True, skip_accept_encoding=True)
        conn.putheader("Host", cfg["host"])
        conn.putheader("Content-Length", str(size))
        conn.putheader("Content-Type", content_type)
        conn.putheader("Authorization", sign(cfg, "put", path, headers=signed))
        conn.endheaders()
        remaining = size
        while remaining > 0:
            chunk = stream.read(min(1 << 20, remaining))
            if not chunk:
                raise ValueError("上传内容不完整")
            conn.send(chunk)
            remaining -= len(chunk)
        resp = conn.getresponse()
        body = resp.read().decode("utf-8", errors="replace")
        if resp.status != 200:
            code = _xml_value(body, "Code") or f"HTTP {resp.status}"
            message = _xml_value(body, "Message") or body[:200]
            raise RuntimeError(f"COS 上传失败：{code} {message}")
    except OSError as exc:
        raise RuntimeError(f"连接 COS 失败（{cfg['host']}）：{exc}") from exc
    finally:
        conn.close()
    return {"url": object_url(cfg, key), "key": key, "name": Path(filename).name, "size": size}


def _xml_value(xml, tag):
    start, end = xml.find(f"<{tag}>"), xml.find(f"</{tag}>")
    return xml[start + len(tag) + 2:end] if start != -1 and end != -1 else ""
