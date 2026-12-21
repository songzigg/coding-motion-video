"""Vega Motion 配置读取：.env 文件 + 进程环境变量（环境变量优先），只用标准库。

查找顺序（用第一个存在的文件）：
  1. 环境变量 VEGA_MOTION_ENV_FILE 指定的路径
  2. 脚本所在目录的 .env（tools/.env）
  3. 当前工作目录下的 tools/.env
  4. 当前工作目录下的 .env

任何读取错误都不会抛出，而是记录在 load()["error"] 里，方便启动时打印和接口返回。
"""

import os
from pathlib import Path
import re

TOOLS_DIR = Path(__file__).resolve().parent
_LINE = re.compile(r"^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$")
_cache = {}


def candidates():
    explicit = os.environ.get("VEGA_MOTION_ENV_FILE", "").strip()
    if explicit:
        return [Path(explicit).expanduser()]
    seen, paths = set(), []
    for p in (TOOLS_DIR / ".env", Path.cwd() / "tools" / ".env", Path.cwd() / ".env"):
        key = str(p.resolve())
        if key not in seen:
            seen.add(key)
            paths.append(p)
    return paths


def _value(raw):
    raw = raw.strip()
    if len(raw) >= 2 and raw[0] in "'\"":
        end = raw.find(raw[0], 1)
        if end > 0:                       # 引号内原样保留（可包含 # 和空格）
            return raw[1:end]
    return re.split(r"\s+#", raw, maxsplit=1)[0].strip()   # 去掉行尾注释


def parse(text):
    values, bad = {}, []
    for no, line in enumerate(text.lstrip("\ufeff").splitlines(), 1):
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        m = _LINE.match(line)
        if m:
            values[m.group(1)] = _value(m.group(2))
        else:
            bad.append(no)
    return values, bad


def _read(path):
    data = path.read_bytes()
    for enc in ("utf-8-sig", "gbk"):      # 兼容 Windows 记事本保存的 GBK 文件
        try:
            return data.decode(enc), enc
        except UnicodeDecodeError:
            continue
    raise UnicodeDecodeError("utf-8", data, 0, 1, "既不是 UTF-8 也不是 GBK 编码")


def load():
    """返回 {"path", "values", "error", "bad_lines", "encoding", "searched"}，不会抛异常。"""
    searched = candidates()
    result = {"path": None, "values": {}, "error": "", "bad_lines": [], "encoding": "",
              "searched": [str(p) for p in searched]}
    for path in searched:
        try:
            if not path.is_file():
                continue
            stat = path.stat()
            sig = (str(path), stat.st_mtime_ns, stat.st_size)
            if _cache.get("sig") == sig:  # 文件没变就用缓存；改了 .env 无需重启也会生效
                return _cache["result"]
            text, enc = _read(path)
            values, bad = parse(text)
            result.update(path=str(path), values=values, bad_lines=bad, encoding=enc)
            _cache.update(sig=sig, result=result)
            return result
        except PermissionError:
            result.update(path=str(path), error=f"没有权限读取 {path}（请检查文件属主和权限）")
            return result
        except (OSError, UnicodeDecodeError) as exc:
            result.update(path=str(path), error=f"读取 {path} 失败：{exc}")
            return result
    return result


def get(key, default=""):
    """先取进程环境变量，再取 .env。"""
    value = os.environ.get(key, "").strip()
    if value:
        return value
    return load()["values"].get(key, default)


def report(keys):
    """启动时打印用：说明读到了哪个文件、哪些键（不输出值）。"""
    info = load()
    lines = []
    if info["error"]:
        lines.append(f"配置文件：读取失败 —— {info['error']}")
    elif info["path"]:
        extra = f"，编码 {info['encoding']}" if info["encoding"] != "utf-8-sig" else ""
        lines.append(f"配置文件：{info['path']}（{len(info['values'])} 项{extra}）")
        if info["bad_lines"]:
            lines.append(f"  ⚠ 第 {', '.join(map(str, info['bad_lines']))} 行格式无法识别，应为 KEY=VALUE")
    else:
        lines.append("配置文件：未找到 .env，已查找：" + "；".join(info["searched"]))
    for key in keys:
        src = "环境变量" if os.environ.get(key, "").strip() else (".env" if info["values"].get(key) else "")
        lines.append(f"  {key}：{'已配置（' + src + '）' if src else '未配置'}")
    return "\n".join(lines)
