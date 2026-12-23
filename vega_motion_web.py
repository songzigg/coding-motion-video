#!/usr/bin/env python3
"""Browser UI for Vega Motion (local by default, optional LAN mode). No third-party Python packages needed."""

import argparse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import re
import os
import secrets
import socket
import threading
from urllib.parse import parse_qs, quote, unquote, urlsplit
import webbrowser

from vega_motion import HISTORY, MINDMAP_FORMATS, check_task, load_history, now, save_history, submit_task
import vega_motion_cos as cos
import vega_motion_env as env

HTML = Path(__file__).with_name("vega_motion.html")
ASSETS = Path(__file__).with_name("vega_motion_assets").resolve()
ASSET_TYPES = {".mp4": "video/mp4", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
               ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml"}
TOKEN = secrets.token_urlsafe(32)
LAN = {"on": False, "hosts": set(), "code": ""}   # 局域网模式：允许的主机名 / IP 与访问码
COOKIE = "vm_access"
# 申请试用记录：每条一行 JSON（JSON Lines），默认 tools/logs/（已被 .gitignore 的 logs/、*.log 忽略）
APPLY_LOG = Path(env.get("VEGA_MOTION_APPLY_LOG") or Path(__file__).resolve().with_name("logs") / "vega_motion_apply.log").expanduser()
APPLY_FIELDS = {"company": 200, "name": 100, "jobTitle": 100, "phone": 50, "email": 200,
                "access": 100, "volume": 100, "message": 3000, "time": 50, "page": 500}
APPLY_REQUIRED = {"company": "公司名称", "name": "联系人", "phone": "联系电话", "email": "邮箱"}
APPLY_LOCK = threading.Lock()


def local_ips():
    """本机的局域网 IPv4 地址（不含回环地址）。"""
    ips = set()
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("10.255.255.255", 1))   # 不会真的发包，只用来取默认出口地址
            ips.add(s.getsockname()[0])
    except OSError:
        pass
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ips.add(info[4][0])
    except OSError:
        pass
    return sorted(ip for ip in ips if not ip.startswith("127."))


ACCESS_PAGE = """<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>需要访问码</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f5f6f8;color:#121821;font:15px/1.7 "PingFang SC","Microsoft YaHei",system-ui,sans-serif}
form{width:min(360px,90vw);padding:32px;background:#fff;border:1px solid #dce1e7;border-radius:10px}h1{margin:0 0 6px;font-size:20px}
p{margin:0 0 18px;color:#465261;font-size:13px}input{width:100%;box-sizing:border-box;padding:10px 12px;border:1px solid #c2cad3;border-radius:6px;font:inherit}
button{margin-top:12px;width:100%;padding:10px;border:0;border-radius:6px;background:#1a5fe0;color:#fff;font:inherit;cursor:pointer}.e{color:#d93a40}</style>
<form method="get" action="/"><h1>流金视频播客平台</h1><p class="{cls}">{msg}</p>
<input name="k" placeholder="访问码" autocomplete="off" autofocus required><button>进入</button></form>"""


class Handler(BaseHTTPRequestHandler):
    def _allowed(self):
        host = self.headers.get("Host", "")
        port = self.server.server_port
        names = {"127.0.0.1", "localhost"} | (LAN["hosts"] if LAN["on"] else set())
        return host in {f"{n}:{port}" for n in names}

    def _remote_ok(self):
        """局域网模式下，非本机访问须带访问码（链接参数 k 或 Cookie）。"""
        if not LAN["on"] or self.client_address[0].startswith("127.") or self.client_address[0] == "::1":
            return True
        cookies = dict(c.strip().split("=", 1) for c in self.headers.get("Cookie", "").split(";") if "=" in c)
        return secrets.compare_digest(cookies.get(COOKIE, ""), LAN["code"])

    def _send(self, status, data, content_type="application/json; charset=utf-8"):
        body = data if isinstance(data, bytes) else json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.end_headers()
        self.wfile.write(body)

    def _send_asset(self):
        """产品页的演示视频与图片；支持 Range，便于视频拖动进度。"""
        rel = unquote(self.path.split("?", 1)[0]).lstrip("/")
        file = (ASSETS / rel).resolve()
        if ASSETS not in file.parents or not file.is_file() or file.suffix.lower() not in ASSET_TYPES:
            return self._send(404, {"error": "未找到"})
        size = file.stat().st_size
        start, end = 0, size - 1
        match = re.fullmatch(r"bytes=(\d*)-(\d*)", self.headers.get("Range", "").strip())
        if match and (match[1] or match[2]):
            if match[1]:
                start = int(match[1])
                end = min(int(match[2]), size - 1) if match[2] else size - 1
            else:
                start = max(size - int(match[2]), 0)
            if start > end or start >= size:
                self.send_response(416)
                self.send_header("Content-Range", f"bytes */{size}")
                self.end_headers()
                return
        length = end - start + 1
        self.send_response(206 if match and (match[1] or match[2]) else 200)
        self.send_header("Content-Type", ASSET_TYPES[file.suffix.lower()])
        self.send_header("Content-Length", str(length))
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Cache-Control", "public, max-age=3600")
        if match and (match[1] or match[2]):
            self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        self.end_headers()
        try:
            with file.open("rb") as fh:
                fh.seek(start)
                remaining = length
                while remaining > 0:
                    chunk = fh.read(min(65536, remaining))
                    if not chunk:
                        break
                    self.wfile.write(chunk)
                    remaining -= len(chunk)
        except (BrokenPipeError, ConnectionResetError):
            pass  # 浏览器拖动进度时会主动断开旧请求

    def _upload(self):
        """浏览器把本机文件原样发来，这里流式转存到腾讯云 COS。"""
        try:
            length = int(self.headers.get("Content-Length", "0"))
            name = unquote(self.headers.get("X-File-Name", "")).strip()
            kind = self.headers.get("X-Upload-Kind", "").strip()
            cos.check_upload(kind, name, length)
        except ValueError as exc:
            self.close_connection = True   # 未读取请求体，避免残留数据串到下一个请求
            return self._send(400, {"error": str(exc)})
        try:
            result = cos.upload_stream(self.rfile, length, kind, name)
        except (ValueError, RuntimeError, OSError) as exc:
            self.close_connection = True
            print(f"上传失败 [{kind}] {name}：{exc}", flush=True)
            return self._send(400, {"error": str(exc)})
        print(f"已上传 [{kind}] {name} → {result['url']}", flush=True)
        return self._send(200, result)

    def _apply(self):
        """申请试用：校验后追加写入 APPLY_LOG。"""
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= 64 * 1024:
                raise ValueError("提交内容为空或过大")
            data = json.loads(self.rfile.read(length).decode("utf-8"))
            if not isinstance(data, dict):
                raise ValueError("提交格式不正确")
            record = {"received_at": now()}
            for key, limit in APPLY_FIELDS.items():
                value = data.get(key, "")
                record[key] = (value if isinstance(value, str) else str(value)).strip()[:limit]
            scenes = data.get("scenes") or []
            record["scenes"] = [str(x).strip()[:50] for x in scenes if str(x).strip()][:20] if isinstance(scenes, list) else []
            lack = [label for key, label in APPLY_REQUIRED.items() if not record[key]]
            if lack:
                raise ValueError("请填写：" + "、".join(lack))
            if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", record["email"]):
                raise ValueError("邮箱格式不正确")
            record["ip"] = self.client_address[0]
            record["user_agent"] = self.headers.get("User-Agent", "")[:300]
        except (ValueError, UnicodeDecodeError) as exc:
            return self._send(400, {"error": str(exc) if not isinstance(exc, json.JSONDecodeError) else "提交格式不正确"})
        line = json.dumps(record, ensure_ascii=False) + "\n"
        try:
            with APPLY_LOCK:
                APPLY_LOG.parent.mkdir(parents=True, exist_ok=True)
                fd = os.open(APPLY_LOG, os.O_WRONLY | os.O_CREAT | os.O_APPEND, 0o600)   # 含联系方式，仅本人可读
                with os.fdopen(fd, "a", encoding="utf-8") as fh:
                    fh.write(line)
        except OSError as exc:
            print(f"申请试用写入失败：{exc}", flush=True)
            return self._send(500, {"error": "保存失败，请稍后重试"})
        print(f"收到申请试用：{record['company']} / {record['name']} → {APPLY_LOG}", flush=True)
        return self._send(200, {"ok": True})

    def _authorized(self):
        return self._allowed() and self._remote_ok() and secrets.compare_digest(self.headers.get("X-Local-Token", ""), TOKEN)

    def do_GET(self):
        if not self._allowed():
            return self._send(403, {"error": "禁止访问"})
        url = urlsplit(self.path)
        if not self._remote_ok():
            code = parse_qs(url.query).get("k", [""])[0].strip()
            if url.path == "/" and code and secrets.compare_digest(code, LAN["code"]):
                self.send_response(302)   # 访问码正确：写 Cookie 后去掉链接里的访问码
                self.send_header("Set-Cookie", f"{COOKIE}={quote(code)}; Path=/; Max-Age=2592000; HttpOnly; SameSite=Strict")
                self.send_header("Location", "/")
                self.send_header("Content-Length", "0")
                self.end_headers()
                return None
            if url.path != "/":
                return self._send(401, {"error": "需要访问码"})
            bad = bool(code)
            cls, msg = ("e", "访问码不正确，请重新输入。") if bad else ("", "这是局域网共享的体验服务，请输入启动终端里显示的访问码。")
            page = ACCESS_PAGE.replace("{cls}", cls).replace("{msg}", msg)
            return self._send(401 if bad else 200, page.encode("utf-8"), "text/html; charset=utf-8")
        if url.path == "/":   # 用剥离 query 后的路径，带 ?参数 的首页也能打开
            page = HTML.read_text(encoding="utf-8").replace("__LOCAL_TOKEN__", TOKEN)
            return self._send(200, page.encode("utf-8"), "text/html; charset=utf-8")
        if self.path.startswith(("/videos/", "/img/")):
            return self._send_asset()
        if not self._authorized():
            return self._send(403, {"error": "禁止访问"})
        if self.path == "/api/config":
            try:
                info = env.load()
                lack = cos.missing()
            except Exception as exc:   # 配置异常也要返回 JSON，不能让请求直接断开
                return self._send(200, {"cos": False, "cosMissing": [], "hint": f"读取配置出错：{exc}"})
            hint = ""
            if lack:
                hint = (f"服务端配置文件读取失败：{info['error']}" if info["error"]
                        else f"服务端 .env 中缺少 {'、'.join(lack)}" if info["path"]
                        else "服务端没有找到 .env 配置文件（应放在 tools/.env），也没有设置 COS_* 环境变量")
            return self._send(200, {"cos": not lack, "cosMissing": lack, "hint": hint})
        if self.path == "/api/history":
            try:
                return self._send(200, {"rows": list(reversed(load_history())), "historyPath": str(HISTORY)})
            except (OSError, ValueError) as exc:
                return self._send(500, {"error": str(exc)})
        return self._send(404, {"error": "未找到"})

    def do_POST(self):
        if not self._authorized():
            return self._send(403, {"error": "禁止访问"})
        if self.path == "/api/upload":
            return self._upload()
        if self.path == "/api/apply":
            return self._apply()
        if self.path not in ("/api/submit", "/api/status", "/api/delete"):
            return self._send(404, {"error": "未找到"})
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length <= 0 or length > 65536:
                raise ValueError("请求内容为空或过大")
            data = json.loads(self.rfile.read(length))
            if not isinstance(data, dict):
                raise ValueError("请求格式错误")
            if self.path == "/api/delete":
                task_id = str(data.get("task_id") or "").strip()
                if not task_id:
                    raise ValueError("缺少任务 ID")
                hist = load_history()
                kept = [r for r in hist if r.get("task_id") != task_id]
                if len(kept) == len(hist):
                    raise ValueError("任务不存在")
                save_history(kept)
                return self._send(200, {"ok": True, "task_id": task_id})
            if self.path == "/api/submit":
                mode = int(data.get("mode", 0))
                prompt = str(data.get("prompt", "")).strip()
                if not prompt and not (mode == 3 and (data.get("files") or str(data.get("file_urls") or "").strip())):
                    raise ValueError("请输入不超过 6000 字的描述")
                if len(prompt) > 6000:
                    raise ValueError("请输入不超过 6000 字的描述")
                # target_seconds 为空表示「自动」时长，由平台按内容决定；脑图（mode=3）无视频概念
                raw_seconds = data.get("target_seconds")
                seconds = None if raw_seconds in (None, "") else int(raw_seconds)
                if seconds is not None and not 30 <= seconds <= 420:
                    raise ValueError("时长需在 30 到 420 秒之间（最长 7 分钟）")
                files = []
                for item in data.get("files") or []:
                    if isinstance(item, dict) and str(item.get("url") or "").strip():
                        entry = {"url": str(item["url"]).strip()}
                        if str(item.get("name") or "").strip():
                            entry["name"] = str(item["name"]).strip()[:200]
                        files.append(entry)
                for url in str(data.get("file_urls") or "").splitlines():
                    if url.strip():
                        files.append({"url": url.strip()})
                payload = {
                    "model": str(data.get("model") or "wand-vega-motion-1.0-lite"),
                    "type": int(data.get("type", 0)),
                    "mode": mode,
                    "task_id": str(data.get("task_id") or secrets.token_hex(8)),
                    "prompt": prompt,
                }
                if mode == 3:
                    formats = data.get("formats") or ["json"]
                    if (not isinstance(formats, list) or not formats
                            or not all(isinstance(f, str) and f in MINDMAP_FORMATS for f in formats)):
                        raise ValueError("脑图输出格式仅支持 json、xml、yaml、xmind")
                    payload["formats"] = list(dict.fromkeys(formats))
                else:
                    payload["resolution"] = str(data.get("resolution") or "1080p")
                    payload["aspect"] = str(data.get("aspect") or "16:9")
                if seconds is not None and mode != 3:
                    payload["target_seconds"] = seconds
                if files:
                    payload["files"] = files
                if mode != 3:
                    for key in ("narration", "voice", "avatar", "callback_url"):
                        if str(data.get(key) or "").strip():
                            payload[key] = str(data[key]).strip()
                    sample = data.get("voice_sample")
                    if isinstance(sample, dict) and str(sample.get("url") or "").strip():
                        payload["voice_sample"] = {"url": str(sample["url"]).strip(),
                                                   "consent": sample.get("consent") is True}
                    image = data.get("avatar_image")
                    if isinstance(image, dict) and str(image.get("url") or "").strip():
                        payload["avatar_image"] = {"url": str(image["url"]).strip()}
                        if image.get("gender"):
                            payload["avatar_image"]["gender"] = str(image["gender"])
                if str(data.get("appid") or "").strip():
                    payload["appid"] = int(data["appid"])
                result = submit_task(payload)
            else:
                result = check_task(str(data.get("task_id") or "").strip() or None)
            return self._send(200, result)
        except (ValueError, RuntimeError, OSError, json.JSONDecodeError) as exc:
            return self._send(400, {"error": str(exc)})


def main():
    parser = argparse.ArgumentParser(description="启动 Vega Motion 本机网页")
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--no-browser", action="store_true")
    parser.add_argument("--lan", action="store_true", help="允许局域网内其他设备访问（需访问码）")
    parser.add_argument("--allow-host", action="append", default=[], metavar="NAME",
                        help="局域网模式下额外允许的主机名，例如 mymac.local，可重复")
    args = parser.parse_args()
    lan = args.lan or env.get("VEGA_MOTION_WEB_LAN").lower() in ("1", "true", "yes", "on")
    if lan:
        ips = local_ips()
        LAN.update(on=True, code=env.get("VEGA_MOTION_WEB_ACCESS_CODE") or secrets.token_urlsafe(6),
                   hosts=set(ips) | {socket.gethostname(), socket.gethostname().split(".")[0] + ".local"} | set(args.allow_host))
    server = ThreadingHTTPServer(("0.0.0.0" if lan else "127.0.0.1", args.port), Handler)
    url = f"http://127.0.0.1:{server.server_port}/"
    print(f"网页地址：{url}")
    if lan:
        for ip in ips or ["<本机IP>"]:
            print(f"局域网地址：http://{ip}:{server.server_port}/?k={LAN['code']}")
        print(f"访问码：{LAN['code']}（其他设备首次打开需要；本机访问不需要）")
        print("注意：局域网内拿到访问码的人都能用你的 API 额度生成视频、上传到你的 COS。")
    print(env.report(["VEGA_MOTION_API_KEY", "COS_SECRET_ID", "COS_SECRET_KEY", "COS_BUCKET", "COS_REGION"]))
    if cos.missing():
        print("  ⚠ 腾讯云 COS 未配置完整，网页无法上传形象 / 录音 / 素材")
    print(f"历史文件：{HISTORY}\n申请试用日志：{APPLY_LOG}\n按 Ctrl+C 退出")
    if not args.no_browser:
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n已停止")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
