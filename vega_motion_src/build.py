import sys, pathlib, re
src = pathlib.Path(sys.argv[1]).read_text(encoding='utf-8')
b = pathlib.Path(__file__).resolve().parent   # 同目录下的 app.css / app.html / app.js / coop.py
css, html, js = (b / 'app.css').read_text(encoding='utf-8'), (b / 'app.html').read_text(encoding='utf-8'), (b / 'app.js').read_text(encoding='utf-8')
css += (b / 'create.css').read_text(encoding='utf-8')          # 创作首页 #/create
html = (b / 'create.html').read_text(encoding='utf-8') + html
assert js.count('/*__CREATE_JS__*/') == 1
js = js.replace('/*__CREATE_JS__*/', (b / 'create.js').read_text(encoding='utf-8').strip())
def rep(old, new):
    global src
    n = src.count(old)
    assert n == 1, (n, old[:80])
    src = src.replace(old, new)
rep('</style>', css + '</style>')
rep('<meta name="theme-color" content="#0f141a">', '''<meta name="theme-color" content="#f5f6f8">
<script>(function(){var t='light';try{t=localStorage.getItem('vm-theme')||'light'}catch(e){}if(t!=='dark')t='light';document.documentElement.dataset.theme=t;var m=document.querySelector('meta[name=theme-color]');if(m)m.content=t==='dark'?'#0f141a':'#f5f6f8';})();</script>''')
rep('''      <span class="name">流金<i>视频播客平台</i></span>
    </a>''', '''      <span class="name"><span class="name-site">流金<i>视频播客平台</i></span><span class="name-app">流金 AI 视频平台</span></span>
    </a>
    <nav class="app-tabs" aria-label="在线体验">
      <a href="#/create" data-tab="studio"><span class="mono">01</span>视频生成</a>
      <a href="#/tasks" data-tab="tasks"><span class="mono">02</span>任务管理</a>
    </nav>''')
rep('''      <a href="#access">接入</a>
    </nav>
    <button class="btn btn-primary btn-sm" type="button" data-open-apply>申请试用</button>''', '''      <a href="#access">合作</a>
    </nav>
    <div class="nav-right">
      <button class="theme-tg" type="button" id="themeToggle" aria-label="切换深色/浅色" title="切换深色/浅色">
        <svg class="i-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"/></svg>
        <svg class="i-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/></svg>
      </button>
      <span class="svc" id="stSvc"><i></i><span>本机服务</span></span>
      <a class="btn btn-ghost btn-sm only-app" href="#top">产品介绍</a>
      <button class="btn btn-ghost btn-sm" type="button" data-open-apply>申请试用</button>
      <a class="btn btn-primary btn-sm only-home" href="#/create">在线体验</a>
    </div>''')
rep('''        <button class="btn btn-primary" type="button" data-open-apply>申请试用</button>
        <a class="btn btn-ghost" href="#access">查看接入方式</a>''', '''        <a class="btn btn-primary" href="#/create">在线体验</a>
        <button class="btn btn-ghost" type="button" data-open-apply>申请试用</button>''')
rep('<div class="note reveal" style="--i:4"><i></i>流金视频播客平台现已开放试用申请</div>',
    '<div class="note reveal" style="--i:4"><i></i>现已开放在线体验：一句话或一份课件，几分钟出片</div>')
rep('''        <button class="btn btn-primary" type="button" data-open-apply>前往申请试用</button>
        <a class="btn btn-ghost" href="#access">查看接入方式</a>''', '''        <a class="btn btn-primary" href="#/create">立即在线体验</a>
        <button class="btn btn-ghost" type="button" data-open-apply>前往申请试用</button>''')
rep('<h2>流金视频播客平台<br>现已开放试用申请<em>', '<h2>流金视频播客平台<br>现已开放在线体验<em>')
# ---- 场景改名（与体验台灵感卡片一致） ----
SCENES = [  # 旧名, 旧标签, 旧描述, 新名, 新标签, 新描述
    ('知识讲解', 'EXPLAINER', '课程、科普、习题讲解', '科普讲解', 'SCIENCE', '科学原理、自然现象、知识科普'),
    ('营销宣传', 'PROMO', '品牌片、发布会、活动预告', '工程拆解', 'ENGINEERING', '产品结构、部件拆解、工艺流程'),
    ('电商商品', 'ECOMMERCE', '3D 细节展示、卖点短片、价格卡', '商品介绍', 'PRODUCT', '3D 细节展示、卖点短片、价格卡'),
    ('新闻资讯', 'NEWS', '快讯、数据解读、标题包装', '课件微课', 'MICRO-LESSON', '课件讲解、知识点串讲、习题讲解'),
    ('体育赛事', 'SPORTS', '战报、积分榜、高光包装', '时事报道', 'NEWS', '新闻快讯、赛事战报、标题包装'),
    ('金融播报', 'FINANCE', '收盘播报、财报、K 线', '数据解读', 'DATA', '行情解读、财报分析、图表动效'),
    ('品牌片头', 'BRANDING', 'Logo 演绎、片头片尾', '品牌发布', 'LAUNCH', 'Logo 演绎、新品发布、片头片尾'),
]
for old, otag, odesc, new, ntag, ndesc in SCENES:
    rep(f'<h3>{old} <small>{otag}</small></h3><p>{odesc}</p>', f'<h3>{new} <small>{ntag}</small></h3><p>{ndesc}</p>')
    rep(f'aria-label="播放{old}演示视频"', f'aria-label="播放{new}演示视频"')
    rep(f"name:'{old}', tag:'{otag}', desc:'{odesc}'", f"name:'{new}', tag:'{ntag}', desc:'{ndesc}'")
    rep(f'value="{old}"><span>{old}</span>', f'value="{new}"><span>{new}</span>')
rep('覆盖从知识讲解到品牌片头的主流内容类型', '覆盖从课件微课到品牌发布的主流内容类型')
rep('<h3 id="demoTitle">知识讲解</h3>', '<h3 id="demoTitle">科普讲解</h3>')
rep('id="demoPhTitle">知识讲解<', 'id="demoPhTitle">科普讲解<')
rep('id="demoTag">EXPLAINER<', 'id="demoTag">SCIENCE<')
for o, n in [("label:'人口普查·数据解读'", "label:'人口结构·地理微课'"), ("label:'赛事战报'", "label:'赛事快讯'"),
             ("label:'行情播报'", "label:'行情解读'"), ("label:'片头演绎'", "label:'品牌演绎'"), ("label:'快剪样片'", "label:'拆解样片'")]:
    rep(o, n)
exec((b / 'coop.py').read_text(encoding='utf-8'))
# ---- 申请试用：提交到本地服务 /api/apply，写入日志文件 ----
rep("const APPLY_ENDPOINT = '';", "const APPLY_ENDPOINT = '__LOCAL_TOKEN__'.startsWith('__') ? '' : '/api/apply';")
rep("headers:{'Accept':'application/json','Content-Type':'application/json'}, body: JSON.stringify({...d, _subject:",
    "headers:{'Accept':'application/json','Content-Type':'application/json','X-Local-Token':'__LOCAL_TOKEN__'}, body: JSON.stringify({...d, _subject:")
rep("if (!r.ok) throw new Error('HTTP ' + r.status);",
    "if (!r.ok){ let m = ''; try { m = (await r.json()).error || ''; } catch(_){} throw new Error(m || ('HTTP ' + r.status)); }")
rep("applyStatus.textContent = '提交失败，请稍后重试或直接邮件联系 ' + APPLY_MAILTO;",
    "applyStatus.textContent = '提交失败' + (err && err.message ? '（' + err.message + '）' : '') + '，请稍后重试或直接邮件联系 ' + APPLY_MAILTO;")
# ---- 底部 CTA：全幅动效集锦背景 ----
rep('<div class="cta-box reveal">\n      <i class="vf tl"></i><i class="vf tr"></i><i class="vf bl"></i><i class="vf br"></i>',
    '<div class="cta-box has-reel reveal">\n      <div class="cta-reel" aria-hidden="true"><video id="ctaReel" muted loop playsinline preload="none" poster="videos/showreel.jpg"><source src="videos/showreel.mp4" type="video/mp4"></video></div>\n'
    '      <div class="cta-reel-tag mono" aria-hidden="true"><i></i>SHOWREEL · 平台样片集锦</div>\n'
    '      <i class="vf tl"></i><i class="vf tr"></i><i class="vf bl"></i><i class="vf br"></i>')
# ---- 删除「核心指标」四格数据条 ----
_s = src.index('<section class="stats" aria-label="核心指标">'); _e = src.index('</section>', _s) + len('</section>')
src = src[:_s] + src[_e:].lstrip('\n')
# ---- 特效库六个分类倒序：图形与讲解在前、文字动效在后，默认选中第一个 ----
_tabs = re.findall(r'        <button class="fx-tab[^"]*" data-fx="(\w+)" role="tab" aria-selected="\w+"><span class="mono">\d+</span>(.*?)</button>\n', src)
assert len(_tabs) == 6, _tabs
_a = src.index('        <button class="fx-tab'); _b = src.index('</button>\n', src.rindex('<button class="fx-tab')) + len('</button>\n')
src = src[:_a] + ''.join(
    f'        <button class="fx-tab{" is-active" if i == 0 else ""}" data-fx="{k}" role="tab" aria-selected="{"true" if i == 0 else "false"}"><span class="mono">{i + 1:02d}</span>{body}</button>\n'
    for i, (k, body) in enumerate(reversed(_tabs))) + src[_b:]
_first = _tabs[-1][0]
rep('<div class="fx-demo is-active" data-fx="typo">', '<div class="fx-demo" data-fx="typo">')
rep(f'<div class="fx-demo" data-fx="{_first}">', f'<div class="fx-demo is-active" data-fx="{_first}">')
rep("let currentFx = 'typo';", f"let currentFx = '{_first}';")
# ---- 特效库「公式推导」：换成竖版视频 ----
_fa = src.index('<div class="fx-cell"><div class="fx-cap">公式推导</div>')
_fb = src.index('</div></div></div>', src.index('<div class="formula">', _fa)) + len('</div></div></div>')
src = src[:_fa] + ('<div class="fx-cell fx-cell-video"><div class="fx-cap">公式推导</div><div class="demo">'
    '<video id="fxFormula" muted loop playsinline preload="metadata" poster="videos/formula.jpg">'
    '<source src="videos/formula.mp4" type="video/mp4"></video></div></div>') + src[_fb:]
# ---- 特效库「柱状竞速」：换成竖版视频 ----
_fa = src.index('<div class="fx-cell"><div class="fx-cap">柱状竞速</div>')
_fb = src.index('</div></div></div>', src.index('<div class="race">', _fa)) + len('</div></div></div>')
src = src[:_fa] + ('<div class="fx-cell fx-cell-video"><div class="fx-cap">柱状竞速</div><div class="demo">'
    '<video id="fxBarRace" muted loop playsinline preload="metadata" poster="videos/barchart.jpg">'
    '<source src="videos/barchart.mp4" type="video/mp4"></video></div></div>') + src[_fb:]
# ---- 特效库「时间轴」：换成竖版视频 ----
_fa = src.index('<div class="fx-cell"><div class="fx-cap">时间轴</div>')
_fb = src.index('</div></div></div></div>', src.index('<div class="tl">', _fa)) + len('</div></div></div></div>')
src = src[:_fa] + ('<div class="fx-cell fx-cell-video"><div class="fx-cap">时间轴</div><div class="demo">'
    '<video id="fxTimeline" muted loop playsinline preload="metadata" poster="videos/timeline.jpg">'
    '<source src="videos/timeline.mp4" type="video/mp4"></video></div></div>') + src[_fb:]
# ---- 特效库「流程图生长」：换成竖版视频 ----
_fa = src.index('<div class="fx-cell"><div class="fx-cap">流程图生长</div>')
_fb = src.index('</svg></div></div>', _fa) + len('</svg></div></div>')
src = src[:_fa] + ('<div class="fx-cell fx-cell-video"><div class="fx-cap">流程图生长</div><div class="demo">'
    '<video id="fxFlowchart" muted loop playsinline preload="metadata" poster="videos/flowchart.jpg">'
    '<source src="videos/flowchart.mp4" type="video/mp4"></video></div></div>') + src[_fb:]
rep('</footer>', '</footer>\n' + html)
assert '<script' not in js and '</script' not in js, 'app.js / create.js 须为纯 JS，script 标签由这里添加'
rep('</body>', '\n<script>\n' + js.strip() + '\n</script>\n</body>')
pathlib.Path(sys.argv[2]).write_text(src, encoding='utf-8')
print('ok', len(src))
