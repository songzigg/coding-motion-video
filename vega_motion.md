# Vega Motion 本机脚本

脚本使用 Python 标准库，无需安装依赖。提交和查询结果会保存在本机
`~/.local/share/dayou/vega_motion_history.json`，不会保存 API 密钥。

在 `tools/.env` 中设置密钥（文件已加入 Git 忽略列表，用 git 部署时须手动拷到服务器）。
配置按以下顺序查找，用第一个存在的文件；进程环境变量优先于文件，可直接用 systemd / Docker 注入：

1. 环境变量 `VEGA_MOTION_ENV_FILE` 指定的路径
2. 脚本所在目录的 `.env`（即 `tools/.env`）
3. 当前工作目录下的 `tools/.env`
4. 当前工作目录下的 `.env`

文件格式为 `KEY=VALUE`，支持 `export` 前缀、等号两边空格、引号、`#` 注释、Windows 换行，UTF-8（含 BOM）或 GBK 编码。
修改 `.env` 后无需重启即可生效。启动时终端会打印读到了哪个文件、各项是否已配置（不显示值）；
网页上传区域也会提示具体原因（没找到文件、没有权限、缺哪一项）。

在服务器上单独检查配置：

```bash
python3 -c "import sys; sys.path.insert(0, 'tools'); import vega_motion_env as e; print(e.report(['VEGA_MOTION_API_KEY', 'COS_SECRET_ID', 'COS_SECRET_KEY', 'COS_BUCKET', 'COS_REGION']))"
```

示例：

```bash
VEGA_MOTION_API_KEY=你的密钥

# 网页上传形象 / 录音 / 素材用的腾讯云 COS（不配置则网页无法上传）
COS_SECRET_ID=AKID...
COS_SECRET_KEY=...
COS_BUCKET=bucketname-1250000000
COS_REGION=ap-shanghai
COS_DOMAIN=https://cdn.example.com   # 可选：自定义/CDN 域名，不填用默认 COS 域名
COS_BASE_PATH=uploads/               # 可选：对象前缀
COS_URL_MODE=public                  # 可选：私有读桶改为 presign（返回带签名的临时链接）
COS_PRESIGN_SECONDS=86400            # 可选：presign 链接有效期，须覆盖生成耗时
```

## 网页操作

在项目根目录执行：

```bash
python3 tools/vega_motion_web.py
```

浏览器会自动打开 `http://127.0.0.1:8765/`。页面沿用「流金视频播客平台」产品站的视觉风格，包含四个视图：

- `#/` 产品介绍：工作流、八大场景（可「演示」样片或「试做」带入提示词）、特效库、规格、全链路、接入方式与申请试用。
- `#/create` 创作首页：「视频生成」的入口，填写描述、素材和参数，点「确定」带到 `#/studio`，在那里提交；每次进入都从空白开始，任务的「编辑」「详情」和缩略图只把原参数带到 `#/studio`，不会带到这里；切换模式会保留文字、清空附件并重置参数。
- `#/studio` 视频生成：左侧选择自由生成 / 课件讲解、时长、数字人（含上传形象）、配音（含试听与克隆声音）、
  参考素材和高级设置；右侧监视器显示生成进度（每 15 秒刷新），完成后直接播放成片。
- `#/tasks` 任务管理：按模式筛选本地历史，点缩略图打开成片或脑图，已完成的任务可编辑参数后重新提交，任务可删除（仅删本机历史，无法恢复），或按任务 ID 查询状态与接口 JSON。

产品页的演示视频与图片放在 `tools/vega_motion_assets/`（约 41 MB），由本地服务以 `/videos/`、`/img/` 提供。
底部 CTA 背景的动效集锦 `videos/showreel.mp4` 由样片剪辑而成，换片段或重做时运行（需要 ffmpeg）：

```bash
bash tools/make_showreel.sh
```

片段、起点、转场写在脚本顶部的 `CLIPS` / `TRANSITIONS` 里。

时长选「自动」时不传 `target_seconds`，由平台按内容决定。
形象照片、克隆录音和参考素材都在网页里直接选择或拖入本地文件，由本地服务上传到腾讯云 COS
（`{COS_BASE_PATH}/vega-motion/日期/随机名.后缀`），再把 COS 链接交给 Vega Motion；COS 密钥只在本地服务里使用。
平台需要能下载这些链接：桶或自定义域名须公有读，否则设 `COS_URL_MODE=presign`。
上传限制按官方《输入输出与规格》：形象照片 JPG/PNG/WEBP ≤ 10 MB；录音 ≤ 30 MB；参考素材按类型分别限制——
课件和文档（PPT/PPTX/PDF/DOC/DOCX）≤ 40 MB 最多 5 个，纯文本（TXT/MD）≤ 2 MB 最多 5 个，
图片（JPG/JPEG/PNG/WEBP/HEIC/HEIF/BMP/GIF）≤ 10 MB 最多 10 张，3D 模型（GLB/GLTF/FBX/OBJ）≤ 40 MB 最多 3 个，
参考视频（MP4/MOV/M4V/WEBM/MKV/AVI/FLV/WMV/3GP/TS/MPG/MPEG）≤ 200 MB、≤ 600 秒最多 1 个。
课件模式须上传 PPT/PPTX/PDF 主课件。
提示词最多 6000 字，目标时长 30–420 秒（最长 7 分钟），分辨率 1080p。
竖屏不再单列模式：网页在输入框下方切换画幅（16:9 / 9:16），两种模式均可用，提交 `aspect=9:16`（课件讲解为 `mode=2` + `aspect=9:16`）；命令行用 `--aspect 9:16` 即可。
文字脑图（`mode=3`）：同一提交接口，`formats` 选 `json / xml / yaml / xmind`（数组，缺省 `["json"]`），可多选；
可上传 1 个参考文件（TXT / MD ≤ 2 MB，PDF / Word / PPT ≤ 40 MB），此时提示词可留空、自动总结；
查询结果返回各格式 `<format>_url`（实时预签名）与 `url_expires_at`，过期后重新查询即得新链接。
命令行：`python3 tools/vega_motion.py submit '主题或原文' --mode 3 --format xml --format json`。
### 申请试用记录

产品页「申请试用」表单提交到本地服务 `/api/apply`，每条申请追加一行 JSON（JSON Lines）到
`tools/logs/vega_motion_apply.log`（文件权限 600，已被 Git 忽略，启动时终端会打印路径）。
可用环境变量或 `.env` 中的 `VEGA_MOTION_APPLY_LOG` 改路径。服务端会校验公司名称、联系人、电话、邮箱。
查看最近的申请：

```bash
tail -n 5 tools/logs/vega_motion_apply.log
```

### 局域网访问

默认只监听 `127.0.0.1`。要让同一内网的其他电脑、手机访问，加 `--lan`：

```bash
python3 tools/vega_motion_web.py --lan
```

终端会打印 `局域网地址：http://<本机IP>:8765/?k=<访问码>`，把这个链接发给同事即可。
首次打开会记住访问码（Cookie，30 天）；只拿到 IP 不带访问码的人会看到输入访问码的页面。本机 127.0.0.1 访问不需要访问码。
访问码默认每次启动随机生成；想固定下来，在 `tools/.env` 加 `VEGA_MOTION_WEB_ACCESS_CODE=自定义访问码`。
也可以在 `.env` 写 `VEGA_MOTION_WEB_LAN=1`，不加参数也以局域网模式启动。用主机名（如 `mymac.local`）以外的域名访问时，加 `--allow-host 域名`。
macOS 首次启动可能弹出「是否允许 Python 接受传入网络连接」，需选择允许。
注意：拿到访问码的人都能用你的 API 额度生成视频、上传文件到你的 COS，只在可信内网使用。

关闭终端或按 `Ctrl+C` 即停止本地服务。如端口被占用，可加 `--port 8766`。
API 密钥和 COS 密钥只留在启动服务的进程里，不会发给浏览器（局域网模式也一样）。

## 命令行操作

提交任务：

```bash
python3 tools/vega_motion.py submit '用简洁的 2D 动效讲解月相变化，依次展示新月、上弦月、满月和下弦月。' \
  --client-task-id motion-demo-001 --seconds 30 --resolution 1080p --aspect 16:9
```

课件讲解示例：

```bash
python3 tools/vega_motion.py submit '逐页讲解这份课件' \
  --mode 2 --file 'https://example.com/slides.pdf' --narration on --voice teacher_female
```

克隆声音 / 自定义数字人形象示例（均须为平台可下载的 HTTPS 直链）：

```bash
python3 tools/vega_motion.py submit '用我的声音讲解勾股定理' \
  --voice-sample 'https://example.com/my-voice.m4a' --voice-consent \
  --avatar-image 'https://example.com/portrait.jpg' --avatar-gender female
```

`--voice-consent` 表示确认录音为本人声音或已获声音主人授权，缺少时拒绝提交。
网页里对应「配音 → 克隆我的声音」和「数字人 → 上传形象」。

`--appid` 按 TokenHub 账号要求填写；此前联调成功的账号无需此项。

查询最近提交的任务，或指定平台返回的任务 ID：

```bash
python3 tools/vega_motion.py status
python3 tools/vega_motion.py status 1320077556-VegaMotion-xxxxxxxx
```

查看最近 20 条本地历史：

```bash
python3 tools/vega_motion.py history
```

需要修改历史文件位置时，设置 `VEGA_MOTION_HISTORY` 为目标 JSON 文件路径。
查询状态会更新对应历史记录；未由本脚本提交的任务可查询，但不会自动加入提交历史。
