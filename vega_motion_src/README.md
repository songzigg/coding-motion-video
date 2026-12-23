# vega_motion.html 构建源

`tools/vega_motion.html` 由本目录的脚本生成，不要直接改那个 HTML，改这里再重新构建。

- `build.py`：以参考页 `wand-vega-motion/index.html` 为底，做精确替换后写出成品
- `create.html` / `create.css` / `create.js`：创作首页 `#/create`（create.js 由 build.py 插入 app.js 的闭包，与创作台共用状态、上传和提交逻辑）
- `app.html` / `app.css` / `app.js`：创作台 `#/studio`、任务管理与各项定制
- `coop.py`：三种合作模式区块（由 build.py exec）

构建（在项目根目录执行）：

```bash
python3 tools/vega_motion_src/build.py /Users/songzigg/Downloads/wand-vega-motion/index.html tools/vega_motion.html
```

改完 `app.js` 可先做语法检查：

```bash
grep -v '^\s*</\?script>\s*$' tools/vega_motion_src/app.js > /tmp/vm_check.js && node --check /tmp/vm_check.js
```
