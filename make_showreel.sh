#!/bin/bash
# 用平台样片剪一条 15.5 秒、带转场的动效集锦，作为产品页底部 CTA 的背景视频。
#
# 用法（在项目根目录）：
#   bash tools/make_showreel.sh                # 读写 tools/vega_motion_assets/videos/
#   bash tools/make_showreel.sh <样片目录> <输出目录>
#
# 输出：showreel.mp4（1280x720、30fps、无音轨）和封面 showreel.jpg。
# 依赖：ffmpeg（macOS 可用 brew install ffmpeg 安装）。
#
# 想换片段：改下面 CLIPS 里的「文件 起点秒数」，每段固定截 SEG 秒；
# 转场依次取 TRANSITIONS（ffmpeg xfade 支持的名字，如 fade / slideleft / wiperight / circleopen）。
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
SRC="${1:-$HERE/vega_motion_assets/videos}"
OUT="${2:-$SRC}"

CLIPS=(
  "marketing.mp4 1.4"   # 手表 3D 爆炸拆解
  "branding.mp4 1.0"    # 音频可视化
  "finance.mp4 5.0"     # K 线走势绘制
  "ecommerce.mp4 6.0"   # 椅子 3D 旋转
  "sports.mp4 20"       # 电竞赛事标题包装
  "social.mp4 2.0"      # 气泡商品卡片
)
TRANSITIONS=(fade slideleft fade wiperight fade)
SEG=3      # 每段秒数
XF=0.5     # 转场重叠秒数
SIZE="1280:720"

command -v ffmpeg >/dev/null || { echo "未找到 ffmpeg，请先安装（brew install ffmpeg）" >&2; exit 1; }
mkdir -p "$OUT"

inputs=()
filter=""
n=${#CLIPS[@]}
for i in "${!CLIPS[@]}"; do
  read -r file start <<< "${CLIPS[$i]}"
  [[ -f "$SRC/$file" ]] || { echo "找不到样片：$SRC/$file" >&2; exit 1; }
  inputs+=(-ss "$start" -t "$SEG" -i "$SRC/$file")
  filter+="[$i:v]scale=$SIZE:force_original_aspect_ratio=increase,crop=$SIZE,fps=30,setsar=1,format=yuv420p,settb=AVTB[v$i];"
done

prev="v0"
for ((i = 1; i < n; i++)); do
  t="${TRANSITIONS[$(( (i - 1) % ${#TRANSITIONS[@]} ))]}"
  offset=$(awk "BEGIN{print $i * ($SEG - $XF)}")
  filter+="[$prev][v$i]xfade=transition=$t:duration=$XF:offset=$offset[x$i];"
  prev="x$i"
done

total=$(awk "BEGIN{print $n * $SEG - ($n - 1) * $XF}")
fade_out=$(awk "BEGIN{print $total - 0.4}")
filter+="[$prev]fade=t=in:st=0:d=0.4,fade=t=out:st=$fade_out:d=0.4,format=yuv420p[out]"

ffmpeg -v error -y "${inputs[@]}" -filter_complex "$filter" -map "[out]" -an \
  -c:v libx264 -preset slow -crf 27 -pix_fmt yuv420p -profile:v high -movflags +faststart \
  "$OUT/showreel.mp4"
ffmpeg -v error -y -ss 1.2 -i "$OUT/showreel.mp4" -frames:v 1 -q:v 4 "$OUT/showreel.jpg"

echo "已生成 $OUT/showreel.mp4（${total} 秒）和封面 showreel.jpg"
