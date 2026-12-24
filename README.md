# coding-motion-video

**流金视频播客平台**：一个基于腾讯云 WAND Vega Motion 的「AI 代码生成视频」工具。只需一段描述，或上传课件和素材，就能生成带动效、讲解配音和数字人的视频。

项目包含两部分：

- **网页**：产品介绍站、在线生成台和任务管理，放在同一个页面里。
- **命令行**：提交、查询任务，查看历史。

全部用 Python 标准库实现，**不需要安装任何依赖**。

## 功能

- **产品介绍**：工作流、八大应用场景（可看样片，也可一键试做）、特效库（图形与讲解、数据可视化、文字动效等）、规格参数、三种合作模式和申请试用。
- **创作首页**（`#/create`）：「视频生成」的入口。填写描述、添加素材、选好参数后点「确定」，内容会带到创作台，在那里点「生成成片」提交；每次进入都是空白的；也可点创作模板直接填入提示词。
- **视频生成**（`#/studio`）：
  - 两种模式：自由生成、课件讲解；画幅可选横屏 16:9 或竖屏 9:16（两种模式均支持）。
  - 文字脑图（MODE 03）：从主题、原文或上传的文档生成脑图，输出 json / xml / yaml / xmind 多种格式，下载链接实时预签名。
  - 目标时长 30 秒–7 分钟，或选「自动」。
  - 数字人：可选内置形象，也可上传自己的照片。
  - 配音：可试听，也可克隆自己的声音。
  - 参考素材：拖入本地文件，自动上传到腾讯云 COS。
  - 右侧监视器显示实时进度，完成后直接播放成片。
- **任务管理**（`#/tasks`）：按模式筛选本地历史，点缩略图打开成片或脑图，已完成的任务可编辑参数后重新提交，任务可删除（仅删本机历史，无法恢复），或按任务 ID 查询状态与接口 JSON。
- **其他**：浅色和深色主题；局域网模式（凭访问码访问）；API 密钥和 COS 密钥只留在本地服务进程里，不会发给浏览器。

## 快速开始

需要 Python 3.9 或更高版本。

```bash
git clone https://github.com/songzigg/coding-motion-video.git
cd coding-motion-video
cp .env.example .env && chmod 600 .env   # 填入 API 密钥和 COS 配置
python3 vega_motion_web.py
```

浏览器会自动打开 `http://127.0.0.1:8765/`。端口被占用时，加 `--port 8766`。

常用参数：

| 参数 | 说明 |
|---|---|
| `--port N` | 监听端口，默认 8765 |
| `--no-browser` | 启动时不自动打开浏览器 |
| `--lan` | 允许局域网其他设备访问，终端会打印带访问码的链接 |
| `--allow-host NAME` | 局域网模式下额外允许的访问域名 |

## 配置

配置写在 `.env` 里，格式参考 [.env.example](.env.example)。

| 变量 | 必填 | 说明 |
|---|---|---|
| `VEGA_MOTION_API_KEY` | 是 | Vega Motion API 密钥 |
| `COS_SECRET_ID` / `COS_SECRET_KEY` | 网页上传需要 | 腾讯云 COS 密钥 |
| `COS_BUCKET` / `COS_REGION` | 网页上传需要 | 存储桶和地域 |
| `COS_DOMAIN` / `COS_BASE_PATH` | 否 | 自定义域名和对象前缀 |
| `COS_URL_MODE` | 否 | 存储桶为私有读时设为 `presign`，返回带签名的临时链接 |

注意：

- **`.env` 已被 Git 忽略，切勿提交。** 用 git 部署时，需要把它手动拷到服务器上。
- 进程环境变量优先于 `.env` 文件，可以直接用 systemd 或 Docker 注入。
- 修改 `.env` 后不用重启服务，下次请求就会生效。

## 命令行

```bash
# 提交任务
python3 vega_motion.py submit '用简洁的 2D 动效讲解月相变化' --seconds 30 --aspect 16:9

# 课件讲解
python3 vega_motion.py submit '逐页讲解这份课件' --mode 2 --file 'https://example.com/slides.pdf'

# 查询最近一个任务的状态，或指定任务 ID
python3 vega_motion.py status [任务ID]

# 查看本地历史
python3 vega_motion.py history
```

本地历史保存在 `~/.local/share/dayou/vega_motion_history.json`，里面不包含密钥。

## 输入限制

依据官方《输入输出与规格》：

| 项目 | 限制 |
|---|---|
| 提示词 | 最多 6000 字 |
| 时长 / 分辨率 | 30–420 秒（最长 7 分钟），1080p |
| 课件和文档 | PPT/PPTX/PDF/DOC/DOCX，单个 ≤ 40 MB，最多 5 个 |
| 纯文本 | TXT/MD，单个 ≤ 2 MB，最多 5 个 |
| 图片 | JPG/JPEG/PNG/WEBP/HEIC/HEIF/BMP/GIF，单张 ≤ 10 MB，最多 10 张 |
| 3D 模型 | GLB/GLTF/FBX/OBJ，单个 ≤ 40 MB，最多 3 个 |
| 参考视频 | MP4/MOV/WEBM 等，≤ 200 MB 且 ≤ 600 秒，最多 1 个 |
| 克隆录音 | ≤ 30 MB |
| 数字人照片 | JPG/PNG/WEBP，≤ 10 MB，请用正面无遮挡的半身或全身照 |

## 目录结构

```
vega_motion_web.py      本地网页服务（页面、COS 上传、接口代理、申请试用）
vega_motion.py          命令行与接口封装、参数校验
vega_motion_cos.py      腾讯云 COS 上传与签名
vega_motion_env.py      .env 读取与配置自检
vega_motion.html        构建好的网页（由 vega_motion_src 生成，不要直接改）
vega_motion_src/        网页构建源：build.py、app.html、app.css、app.js、coop.py
vega_motion_assets/     演示视频、封面和图片
make_showreel.sh        剪辑 CTA 背景的动效集锦（需要 ffmpeg）
vega_motion.md          详细使用说明
```

## 修改网页

`vega_motion.html` 是构建产物。要改页面，就修改 `vega_motion_src/` 里的源文件，再重新构建：

```bash
python3 vega_motion_src/build.py <参考页 index.html> vega_motion.html
```

参考页不在本仓库中，详见 [vega_motion_src/README.md](vega_motion_src/README.md)。服务每次请求都会重新读取这个 HTML，所以改完只需刷新浏览器；改了 Python 代码则需要重启服务。

## 安全提示

- 局域网模式下，拿到访问码的人都能用你的 API 额度生成视频、往你的 COS 上传文件，只在可信的内网里使用。
- 申请试用记录写在 `logs/` 下，含有个人信息，已被 Git 忽略。

## 许可证

[Apache License 2.0](LICENSE)
