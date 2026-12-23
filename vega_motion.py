#!/usr/bin/env python3
"""Submit and inspect Vega Motion tasks, keeping a local JSON history."""

import argparse
import json
import os
from pathlib import Path
import sys
from datetime import datetime, timezone
from urllib.error import HTTPError, URLError
from urllib.parse import quote
from urllib.request import Request, urlopen
from uuid import uuid4

import vega_motion_env as env

API_URL = "https://tokenhub.tencentmaas.com/v1/wand/vega-motion"
HISTORY = Path(os.environ.get(
    "VEGA_MOTION_HISTORY",
    "~/.local/share/dayou/vega_motion_history.json",
)).expanduser()


def now():
    return datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds")


def load_history():
    if not HISTORY.exists():
        return []
    data = json.loads(HISTORY.read_text(encoding="utf-8"))
    if not isinstance(data, list):
        raise ValueError(f"历史文件格式错误：{HISTORY}")
    return data


def save_history(rows):
    HISTORY.parent.mkdir(parents=True, exist_ok=True)
    temp = HISTORY.with_name(HISTORY.name + ".tmp")
    temp.write_text(json.dumps(rows, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    temp.replace(HISTORY)


def request(method, url, payload=None):
    token = env.get("VEGA_MOTION_API_KEY")
    if not token:
        info = env.load()
        where = info["error"] or (f"已读取 {info['path']}，但其中没有该项" if info["path"] else "未找到 .env 文件")
        raise ValueError(f"未配置 VEGA_MOTION_API_KEY（{where}）")
    body = json.dumps(payload, ensure_ascii=False).encode("utf-8") if payload else None
    req = Request(url, data=body, method=method, headers={
        "Authorization": "Bearer " + token,
        "Content-Type": "application/json",
    })
    try:
        with urlopen(req, timeout=60) as response:
            return json.load(response)
    except HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"接口返回 HTTP {exc.code}：{detail}") from exc
    except URLError as exc:
        raise RuntimeError(f"请求失败：{exc.reason}") from exc


def submit(args):
    mindmap = args.mode == 3
    payload = {
        "model": args.model,
        "type": args.type,
        "mode": args.mode,
        "task_id": args.client_task_id or f"motion-{uuid4().hex[:12]}",
        "prompt": args.prompt,
    }
    if args.formats:
        payload["formats"] = args.formats
    if not mindmap:
        payload["target_seconds"] = args.seconds
        payload["resolution"] = args.resolution
        payload["aspect"] = args.aspect
    if args.appid is not None:
        payload["appid"] = args.appid
    if args.files:
        payload["files"] = [{"url": url} for url in args.files]
    if not mindmap:
        if args.narration:
            payload["narration"] = args.narration
        if args.voice:
            payload["voice"] = args.voice
        if args.avatar:
            payload["avatar"] = args.avatar
        if args.voice_sample:
            if not args.voice_consent:
                raise ValueError("使用 --voice-sample 须同时传 --voice-consent，确认本人声音或已获授权")
            payload["voice_sample"] = {"url": args.voice_sample, "consent": True}
        if args.avatar_image:
            payload["avatar_image"] = {"url": args.avatar_image}
            if args.avatar_gender:
                payload["avatar_image"]["gender"] = args.avatar_gender
    if args.callback_url:
        payload["callback_url"] = args.callback_url
    result = submit_task(payload)
    print(json.dumps(result, ensure_ascii=False, indent=2))
    print(f"\n已记录到 {HISTORY}")


def submit_task(payload):
    validate_payload(payload)
    result = request("POST", API_URL, payload)
    task_id = result.get("task_id")
    if not task_id:
        raise RuntimeError("提交响应缺少 task_id：" + json.dumps(result, ensure_ascii=False))
    rows = load_history()
    rows.append({"task_id": task_id, "submitted_at": now(), "request": payload,
                 "status": result.get("status"), "latest_response": result})
    save_history(rows)
    return result


# 参考素材 files[]：按官方《输入输出与规格》的类型、单任务数量上限（单文件大小在上传时由 vega_motion_cos 校验）
FILE_GROUPS = (
    ("课件和文档", {".ppt", ".pptx", ".pdf", ".doc", ".docx"}, 5),
    ("纯文本", {".txt", ".md"}, 5),
    ("参考图片", {".jpg", ".jpeg", ".png", ".webp", ".heic", ".heif", ".bmp", ".gif"}, 10),
    ("3D 模型", {".glb", ".gltf", ".fbx", ".obj"}, 3),
    ("参考视频", {".mp4", ".mov", ".m4v", ".webm", ".mkv", ".avi", ".flv", ".wmv", ".3gp", ".ts", ".mpg", ".mpeg"}, 1),
)


# 文字脑图（mode=3）输出格式：formats 数组，缺省 ["json"]
MINDMAP_FORMATS = ("json", "xml", "yaml", "xmind")
# 脑图模式参考素材：单任务最多 1 个；TXT/MD ≤ 2 MB，文档类 ≤ 40 MB（大小在提交前由上传方校验）
MINDMAP_FILE_EXTS = {".txt", ".md", ".pdf", ".doc", ".docx", ".ppt", ".pptx"}
MINDMAP_TEXT_EXTS = {".txt", ".md"}


def validate_payload(payload):
    prompt = payload.get("prompt")
    mode = payload.get("mode", 0)
    # 脑图模式上传了素材时提示词可留空（自动总结），但长度上限始终有效
    may_be_empty = mode == 3 and bool(payload.get("files"))
    if not isinstance(prompt, str) or len(prompt.strip()) > 6000 or not (prompt.strip() or may_be_empty):
        raise ValueError("提示词须为 1–6000 个字符")
    task_id = payload.get("task_id")
    if not isinstance(task_id, str) or not 1 <= len(task_id) <= 128 or any(ord(c) < 32 for c in task_id):
        raise ValueError("任务 ID 须为 1–128 个字符且不能包含控制字符")
    seconds = payload.get("target_seconds")
    if seconds is not None and (type(seconds) is not int or not 30 <= seconds <= 2700):
        raise ValueError("目标时长须为 30–2700 秒")
    if payload.get("type", 0) != 0 or mode not in (0, 1, 2, 3):
        raise ValueError("type 仅支持 0；mode 仅支持 0、1、2、3")
    if mode == 3:
        # 文字脑图：校验输出格式；忽略视频专属字段，不传给平台
        formats = payload.get("formats")
        if formats is None:
            payload["formats"] = ["json"]
        elif (not isinstance(formats, list) or not formats
              or not all(isinstance(f, str) and f in MINDMAP_FORMATS for f in formats)):
            raise ValueError("脑图输出格式仅支持 json、xml、yaml、xmind")
        else:
            payload["formats"] = list(dict.fromkeys(formats))
        for key in ("resolution", "aspect", "target_seconds", "narration", "voice", "avatar",
                    "voice_sample", "avatar_image"):
            payload.pop(key, None)
    else:
        formats = payload.get("formats")
        if formats is not None:
            raise ValueError("formats 仅在文字脑图（mode=3）时可用")
        if payload.get("resolution", "1080p") != "1080p":
            raise ValueError("分辨率仅支持 1080p")
        if payload.get("aspect", "16:9") not in ("16:9", "9:16"):
            raise ValueError("画幅仅支持 16:9、9:16")
        if payload.get("narration") not in (None, "auto", "on", "off"):
            raise ValueError("旁白仅支持 auto、on、off")
        if payload.get("narration") == "off" and (payload.get("voice") or payload.get("avatar") or payload.get("voice_sample") or payload.get("avatar_image")):
            raise ValueError("关闭旁白时不能设置音色或数字人")
        if payload.get("voice") and payload.get("voice_sample") or payload.get("avatar") and payload.get("avatar_image"):
            raise ValueError("系统音色/样本音色、系统数字人/图片数字人不可同时设置")
    sample = payload.get("voice_sample")
    if sample is not None:
        if not isinstance(sample, dict) or not str(sample.get("url", "")).startswith("https://"):
            raise ValueError("音色样本须提供 HTTPS 直链")
        if sample.get("consent") is not True:
            raise ValueError("使用克隆音色须确认录音为本人声音或已获得声音主人授权")
    image = payload.get("avatar_image")
    if image is not None:
        if not isinstance(image, dict) or not str(image.get("url", "")).startswith("https://"):
            raise ValueError("数字人形象须提供 HTTPS 图片直链")
        if image.get("gender") not in (None, "female", "male", "cartoon"):
            raise ValueError("形象类型仅支持 female、male、cartoon")
    appid = payload.get("appid")
    if appid is not None and (type(appid) is not int or not 1 <= appid <= 4294967295):
        raise ValueError("appid 须为 1–4294967295 的整数")
    files = payload.get("files", [])
    if not isinstance(files, list):
        raise ValueError("files 须为数组")
    if mode == 3 and len(files) > 1:
        raise ValueError("文字脑图最多上传 1 个参考文件")
    counts = {}
    for file in files:
        if not isinstance(file, dict) or not isinstance(file.get("url"), str) or not file["url"].startswith("https://"):
            raise ValueError("参考素材须提供 HTTPS 直链")
        ext = Path(str(file.get("name") or file["url"]).split("?", 1)[0].split("#", 1)[0]).suffix.lower()
        if mode == 3:
            if ext not in MINDMAP_FILE_EXTS:
                raise ValueError("脑图参考文件仅支持 TXT、MD、PDF、Word、PPT")
        else:
            group = next((g for g in FILE_GROUPS if ext in g[1]), None)
            if group is None:
                raise ValueError(f"不支持的参考素材类型：{ext or '（无后缀）'}")
            counts[group[0]] = counts.get(group[0], 0) + 1
            if counts[group[0]] > group[2]:
                raise ValueError(f"{group[0]}最多 {group[2]} 个")
    if payload.get("mode") == 2 and not any(str(f.get("name") or f.get("url", "")).split("?", 1)[0].lower().endswith((".ppt", ".pptx", ".pdf")) for f in files):
        raise ValueError("课件讲解模式须提供 PPT、PPTX 或 PDF 主课件")


def status(args):
    result = check_task(args.task_id)
    print(json.dumps(result, ensure_ascii=False, indent=2))


def check_task(requested_task_id=None):
    rows = load_history()
    task_id = requested_task_id or (rows[-1]["task_id"] if rows else None)
    if not task_id:
        raise ValueError("请传入 task_id，或先提交一个任务")
    result = request("GET", API_URL + "/tasks/" + quote(task_id, safe=""))
    for row in reversed(rows):
        if row.get("task_id") == task_id:
            row["status"] = result.get("status")
            row["checked_at"] = now()
            row["latest_response"] = result
            save_history(rows)
            break
    return result


def history(args):
    for row in reversed(load_history()[-args.limit:]):
        prompt = row.get("request", {}).get("prompt", "")
        print(f"{row.get('submitted_at', '')}  {row.get('status', ''):<12}  "
              f"{row.get('task_id', '')}  {prompt[:60]}")
    print(f"历史文件：{HISTORY}")


def main():
    parser = argparse.ArgumentParser(description="Vega Motion 任务管理")
    commands = parser.add_subparsers(dest="command", required=True)
    create = commands.add_parser("submit", help="提交生成任务")
    create.add_argument("prompt", help="视频描述")
    create.add_argument("--client-task-id", default=None, help="请求中的自定义 task_id")
    create.add_argument("--model", default="wand-vega-motion-1.0-lite")
    create.add_argument("--type", type=int, default=0)
    create.add_argument("--mode", type=int, default=0, help="0 自由生成 / 2 课件讲解 / 3 文字脑图")
    create.add_argument("--format", dest="formats", action="append",
                        choices=MINDMAP_FORMATS, help="脑图输出格式（mode=3），可重复传入；缺省 json")
    create.add_argument("--seconds", type=int, default=30)
    create.add_argument("--resolution", default="1080p")
    create.add_argument("--aspect", default="16:9")
    create.add_argument("--appid", type=int)
    create.add_argument("--file", dest="files", action="append", help="参考素材 HTTPS 直链，可重复传入")
    create.add_argument("--narration", choices=("auto", "on", "off"))
    create.add_argument("--voice")
    create.add_argument("--avatar")
    create.add_argument("--voice-sample", help="克隆音色的录音 HTTPS 直链（10–30 秒清晰人声）")
    create.add_argument("--voice-consent", action="store_true", help="确认录音为本人声音或已获授权")
    create.add_argument("--avatar-image", help="临时数字人形象的图片 HTTPS 直链")
    create.add_argument("--avatar-gender", choices=("female", "male", "cartoon"))
    create.add_argument("--callback-url")
    create.set_defaults(func=submit)
    check = commands.add_parser("status", help="查询任务；默认查询最近提交的一条")
    check.add_argument("task_id", nargs="?")
    check.set_defaults(func=status)
    listing = commands.add_parser("history", help="查看本地提交历史")
    listing.add_argument("--limit", type=int, default=20)
    listing.set_defaults(func=history)
    args = parser.parse_args()
    try:
        args.func(args)
    except (ValueError, RuntimeError, OSError, json.JSONDecodeError) as exc:
        print(f"错误：{exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
