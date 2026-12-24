/* ================================================================
   在线体验：视频生成 / 任务管理（对接本机 vega_motion_web.py）
   ================================================================ */
(function(){
  'use strict';
  const LOCAL_TOKEN = '__LOCAL_TOKEN__';
  const LIVE = !LOCAL_TOKEN.startsWith('__');
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const pad = n => String(n).padStart(2, '0');
  const clock = sec => { sec = Math.max(0, Math.floor(sec)); return `${pad(Math.floor(sec/3600))}:${pad(Math.floor(sec/60)%60)}:${pad(sec%60)}`; };
  // 时长：按百分之一秒取整再拆分（避免 79.59999999999999 这类浮点尾数，也避免四舍五入出「60 秒」），秒最多保留 2 位小数、去掉末尾 0
  const splitDur = s => { const cs = Math.max(0, Math.round(Number(s) * 100)) || 0; const sec = cs % 6000; return {m: Math.floor(cs / 6000), sec, txt: (sec / 100).toFixed(2).replace(/\.?0+$/, '')}; };
  const fmtDur = s => { const d = splitDur(s); return d.m ? `${d.m} 分${d.sec ? ' ' + d.txt + ' 秒' : '钟'}` : `${d.txt} 秒`; };
  const mmss = s => { const d = splitDur(s); return `${d.m}:${d.sec < 1000 ? '0' : ''}${d.txt}`; };

  async function api(path, data){
    if(!LIVE) throw new Error('当前为静态预览，请运行 python3 tools/vega_motion_web.py 后使用在线体验');
    const res = await fetch(path, {
      method: data === undefined ? 'GET' : 'POST',
      headers: {'X-Local-Token': LOCAL_TOKEN, 'Content-Type': 'application/json'},
      body: data === undefined ? undefined : JSON.stringify(data)
    });
    let body; try { body = await res.json(); } catch { body = {}; }
    if(!res.ok) throw new Error(body.error || ('请求失败 HTTP ' + res.status));
    return body;
  }

  let toastTimer;
  function toast(msg, err=false){
    const el = $('stToast');
    el.textContent = msg; el.className = 'st-toast show' + (err ? ' err' : '');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), err ? 4200 : 2600);
  }

  /* ---------- 数据 ---------- */
  const INSPIRE = [
    {key:'knowledge', name:'科普讲解', tag:'SCIENCE', poster:'videos/knowledge.jpg', prompt:'用简洁的 2D 动效讲解月相变化：依次展示新月、上弦月、满月和下弦月，说明成因是月球绕地球公转时被太阳照亮部分的变化，结尾做一段小结。面向初中生，语气亲切。'},
    {key:'marketing', name:'工程拆解', tag:'ENGINEERING', poster:'videos/marketing.jpg', prompt:'为一款智能手表制作工程拆解视频：整机逐层分解出表壳、屏幕、电池、主板和传感器，标注每个部件的作用与工艺亮点，最后重新组装成完整产品，画面高级、节奏紧凑。'},
    {key:'ecommerce', name:'商品介绍', tag:'PRODUCT', poster:'videos/ecommerce.jpg', prompt:'制作一段蓝牙耳机商品介绍视频：主动降噪、40 小时续航、IPX5 防水三个卖点逐一展示，每个卖点配图标和数字动效，最后出现价格卡"到手价 399 元"。'},
    {key:'news', name:'课件微课', tag:'MICRO-LESSON', poster:'videos/news-1.jpg', prompt:'制作一节初中地理微课《我国人口结构变化》：老师出镜讲解，用动态图表展示人口年龄结构和城镇化的变化趋势，配合要点板书逐条出现，结尾留一道思考题。'},
    {key:'sports', name:'时事报道', tag:'NEWS', poster:'videos/sports.jpg', prompt:'制作一条篮球赛事快讯：主队 108:102 击败客队，展示四节比分走势、全场得分王 35 分 8 篮板，以及最后两分钟的逆转过程，标题包装醒目、节奏明快。'},
    {key:'finance', name:'数据解读', tag:'DATA', poster:'videos/finance.jpg', prompt:'制作一段 A 股收盘数据解读：上证指数收涨 0.86%，深证成指涨 1.12%，创业板指涨 1.45%，两市成交额 1.2 万亿。用 K 线和柱状图动态呈现，并解读涨跌背后的原因，风格专业可信。'},
    {key:'branding', name:'品牌发布', tag:'LAUNCH', poster:'videos/branding.jpg', prompt:'制作一段 30 秒的品牌发布片：粒子从四周汇聚成品牌 Logo，伴随光效扫过，最后出现品牌名和标语"让每一帧，都流金"，风格大气、科技感强，不需要配音。'},
    {key:'social', name:'海报与社媒', tag:'SOCIAL', poster:'videos/social.jpg', prompt:'制作一张新品发布会的动态海报视频：标题"秋季新品发布会"逐字揭示，时间地点信息依次飞入，背景有流动光带，节奏轻快，时长 30 秒。'}
  ];
  const AVATAR_THUMB = id => `https://wandlab.cloud.tencent.com/assets/vega-motion-assets/avatars/preset/${id}/thumb.jpg`;
  const AVATARS = [
    {id:'f_teacher', n:'林老师'}, {id:'m_teacher', n:'周老师'}, {id:'f_host', n:'小雨'},
    {id:'m_host', n:'阿哲'}, {id:'m_prof', n:'陈教授'}, {id:'f_sci', n:'苏博士'}
  ];
  const VOICES = [
    {id:'auto', n:'自动适配'}, {id:'off', n:'不配音', freeOnly:true},
    {id:'teacher_female', n:'女老师', d:'知性温柔、耐心专业，适合课堂讲解'},
    {id:'teacher_male', n:'男教师', d:'沉稳可靠、标准普通话，讲解有分量'},
    {id:'fresh_male', n:'男青年', d:'干净清爽、阳光有活力'},
    {id:'gentle_female', n:'女青年', d:'温暖清脆、轻快亲切'},
    {id:'warm_female', n:'温暖女声', d:'温暖友好、清晰自然'},
    {id:'warm_male', n:'温暖男声', d:'温润磁性，适合人文与故事'},
    {id:'anchor_male', n:'男播音', d:'磁性权威，新闻与纪录片解说感'},
    {id:'anchor_female', n:'女播音', d:'播音腔、端庄知性'},
    {id:'clone', n:'克隆我的声音'}
  ];
  const VOICE_SAMPLE = id => `https://wandlab.cloud.tencent.com/assets/vega-motion-assets/voices/${id}.mp3`;
  const voiceName = Object.fromEntries(VOICES.map(v => [v.id, v.n]));
  const avatarName = Object.fromEntries(AVATARS.map(a => [a.id, a.n]));

  /* ---------- 路由 ---------- */
  const views = {create: $('view-create'), studio: $('view-studio'), tasks: $('view-tasks')};
  const heroVideo = document.getElementById('heroVideo');
  function route(){
    const hash = location.hash || '';
    if(hash.startsWith('#/')){
      const [path, query] = hash.slice(2).split('?');
      const name = views[path] ? path : null;
      if(!name){ leaveApp(); return; }
      document.body.classList.add('app-mode');
      for(const [k, el] of Object.entries(views)) el.hidden = k !== name;
      document.querySelectorAll('.app-tabs a').forEach(a => a.classList.toggle('is-active', a.dataset.tab === (name === 'create' ? 'studio' : name)));
      document.body.classList.toggle('create-mode', name === 'create');
      if(heroVideo) heroVideo.pause();
      window.scrollTo({top:0, behavior:'instant'});
      const params = new URLSearchParams(query || '');
      if(name !== 'create') closePop();
      if(name === 'create') enterCreate();
      if(name === 'studio' || name === 'create'){
        if(params.get('mode') === 'course' || params.get('mode') === 'mindmap') setMode(params.get('mode'));
        if(params.get('mode') === 'template' || params.get('aspect') === '9:16') setAspect('9:16');   // 兼容旧链接：竖屏已并入画幅切换
        if(params.has('tpl')) applyInspire(params.get('tpl'));
        if(params.toString()) history.replaceState(null, '', '#/' + name);
      }
      if(name === 'tasks') loadHistory();
    } else leaveApp(hash);
  }
  function leaveApp(hash){
    const wasApp = document.body.classList.contains('app-mode');
    document.body.classList.remove('app-mode', 'create-mode'); closePop();
    Object.values(views).forEach(el => el.hidden = true);
    if(wasApp){
      if(heroVideo && !matchMedia('(prefers-reduced-motion: reduce)').matches) heroVideo.play().catch(() => {});
      const target = hash && hash.length > 1 ? document.getElementById(hash.slice(1)) : null;
      setTimeout(() => target ? target.scrollIntoView({behavior:'instant', block:'start'}) : window.scrollTo({top:0, behavior:'instant'}), 0);
    }
  }
  addEventListener('hashchange', route);

  /* 场景卡片：在「演示」旁加「试做」 */
  document.querySelectorAll('.sc-item .sc-play[data-play]').forEach(btn => {
    const wrap = document.createElement('div'); wrap.className = 'sc-actions';
    btn.replaceWith(wrap); wrap.appendChild(btn);
    const a = document.createElement('a'); a.className = 'sc-try'; a.href = '#/create?tpl=' + btn.dataset.play; a.textContent = '试做';
    wrap.appendChild(a);
  });

  /* ---------- 创作台状态 ---------- */
  const state = {mode:'free', aspect:'16:9', formats:['xmind'], durAuto:true, avatarOn:true, avatar:'f_teacher', gender:'', voice:'auto'};
  /* ---------- 本地上传 → 腾讯云 COS ---------- */
  const MB = 1e6;
  const LIMITS = {
    avatar: {jpg:10, jpeg:10, png:10, webp:10},
    voice: Object.fromEntries('wav mp3 m4a aac ogg opus flac amr webm mp4 mov'.split(' ').map(e => [e, 30])),
    file: {}
  };
  // 参考素材 files[]：按官方《输入输出与规格》分组，单文件上限（MB）与单任务数量上限
  const FILE_GROUPS = [
    {key:'doc',   name:'课件和文档', exts:'ppt pptx pdf doc docx', mb:40,  max:5},
    {key:'text',  name:'纯文本',     exts:'txt md',                mb:2,   max:5},
    {key:'image', name:'参考图片',   exts:'jpg jpeg png webp heic heif bmp gif', mb:10, max:10},
    {key:'model', name:'3D 模型',    exts:'glb gltf fbx obj',      mb:40,  max:3},
    {key:'video', name:'参考视频',   exts:'mp4 mov m4v webm mkv avi flv wmv 3gp ts mpg mpeg', mb:200, max:1, sec:600}
  ];
  FILE_GROUPS.forEach(g => g.exts.split(' ').forEach(e => { LIMITS.file[e] = g.mb; }));
  const FILE_MAX = FILE_GROUPS.reduce((n, g) => n + g.max, 0);
  { const fi = document.getElementById('stFileInput'); if(fi) fi.accept = FILE_GROUPS.flatMap(g => g.exts.split(' ').map(e => '.' + e)).join(','); }
  const groupOf = name => FILE_GROUPS.find(g => g.exts.split(' ').includes(extOf(name)));
  // 读取本地视频时长（浏览器解不了的格式返回 null，交给接口判断）
  const videoSeconds = file => new Promise(resolve => {
    const v = document.createElement('video'), u = URL.createObjectURL(file);
    let settled = false; const done = d => { if(settled) return; settled = true; URL.revokeObjectURL(u); resolve(d); };
    v.preload = 'metadata'; v.muted = true;
    v.onloadedmetadata = () => done(Number.isFinite(v.duration) ? v.duration : null);
    v.onerror = () => done(null); setTimeout(() => done(null), 8000);
    v.src = u;
  });
  const extOf = name => (String(name).split(/[?#]/)[0].match(/\.([a-z0-9]+)$/i) || [])[1]?.toLowerCase() || '';
  const baseName = url => { try { return decodeURIComponent(new URL(url).pathname.split('/').pop()); } catch { return url; } };
  const fmtSize = n => n >= MB ? (n / MB).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1000)) + ' KB';
  let cosReady = LIVE, cosMissing = [], cosError = '', cosHint = '';
  const uploads = {avatar: null, voice: null, files: []};
  let uid = 0;
  function checkFile(file, kind){
    const ext = extOf(file.name), lim = LIMITS[kind][ext];
    if(!lim) throw new Error(`不支持的文件类型：${file.name}`);
    if(file.size > lim * MB) throw new Error(`${file.name} 超过 ${lim} MB 上限`);
    if(!file.size) throw new Error(`${file.name} 是空文件`);
  }
  function uploadFile(item, kind, rerender){
    item.status = 'uploading'; item.progress = 0; item.err = ''; rerender();
    return new Promise(resolve => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/upload');
      xhr.setRequestHeader('X-Local-Token', LOCAL_TOKEN);
      xhr.setRequestHeader('X-File-Name', encodeURIComponent(item.name));
      xhr.setRequestHeader('X-Upload-Kind', kind);
      xhr.setRequestHeader('Content-Type', item.file.type || 'application/octet-stream');
      xhr.upload.onprogress = e => { if(e.lengthComputable){ item.progress = e.loaded / e.total * 100; rerender(true); } };
      xhr.onload = () => {
        let body = {}; try { body = JSON.parse(xhr.responseText); } catch(_){}
        if(xhr.status === 200 && body.url){ item.status = 'done'; item.url = body.url; console.info('[COS 上传成功]', item.name, body.url); }
        else { item.status = 'error'; item.err = body.error || ('上传失败 HTTP ' + xhr.status); console.warn('[COS 上传失败]', item.name, item.err); toast(item.err, true); }
        rerender(); resolve(item);
      };
      xhr.onerror = () => { item.status = 'error'; item.err = '网络错误，上传中断'; toast(item.err, true); rerender(); resolve(item); };
      xhr.send(item.file);
    });
  }
  function fileRow(item, opts = {}){
    const ext = extOf(item.name) || 'file';
    const meta = item.status === 'uploading' ? `上传中 ${Math.round(item.progress || 0)}% · ${fmtSize(item.size || 0)}`
      : item.status === 'error' ? item.err
      : (item.size ? fmtSize(item.size) + ' · ' : '') + '已上传 COS';
    const thumb = opts.thumb ? `<img class="ext" src="${esc(opts.thumb)}" alt="" referrerpolicy="no-referrer">` : `<span class="ext">${esc(ext)}</span>`;
    return `<div class="st-f ${item.status === 'done' ? 'is-done' : item.status === 'error' ? 'is-err' : ''}" data-uid="${item.id}" style="--p:${(item.progress || 0).toFixed(1)}%">
      ${thumb}<div style="min-width:0"><div class="nm" title="${esc(item.name)}">${esc(item.name)}</div><div class="mt">${esc(meta)}</div>${item.status === 'done' && item.url ? `<a class="url" href="${esc(item.url)}" target="_blank" rel="noopener noreferrer" title="${esc(item.url)}">${esc(item.url)}</a>` : ''}</div>
      <div class="ops">${opts.listen ? `<button type="button" data-fop="listen" title="试听">${playing === 'clone' ? '■' : '▶'}</button>` : ''}${item.status === 'done' && item.url ? '<button type="button" data-fop="copy" title="复制在线地址">⧉</button>' : ''}${item.status === 'error' && item.file ? '<button type="button" data-fop="retry" title="重试">↻</button>' : ''}<button type="button" data-fop="remove" title="移除">✕</button></div>
      <i class="bar"></i></div>`;
  }
  function renderUploads(progressOnly){
    if(progressOnly){   // 进度刷新时只改进度条，避免频繁重绘
      [uploads.avatar, uploads.voice, ...uploads.files].forEach(it => {
        if(!it) return;
        document.querySelectorAll(`.st-f[data-uid="${it.id}"]`).forEach(el => { el.style.setProperty('--p', (it.progress || 0).toFixed(1) + '%'); el.querySelector('.mt').textContent = `上传中 ${Math.round(it.progress || 0)}% · ${fmtSize(it.size || 0)}`; });
      });
      return;
    }
    const a = uploads.avatar, v = uploads.voice;
    $('stAvatarState').innerHTML = a ? fileRow(a, {thumb: a.localUrl || a.url}) : '';
    $('stCloneState').innerHTML = v ? fileRow(v, {listen: true}) : '';
    $('stFileList').innerHTML = uploads.files.map(f => fileRow(f)).join('');
    $('stFileCount').textContent = `${uploads.files.length} 个`;
    document.querySelectorAll('[data-drop]').forEach(d => {
      d.classList.toggle('is-disabled', !cosReady);
      d.querySelector('input').disabled = !cosReady;
      if(!cosReady) d.querySelector('.s').textContent = !LIVE ? '静态预览不支持上传'
        : cosError ? `无法读取上传配置（${cosError}）：请确认服务端已更新到最新的 vega_motion_web.py 并重启`
        : `无法上传：${cosHint || '服务端未配置腾讯云 COS（缺少 ' + (cosMissing.join('、') || 'COS_*') + '）'}`;
    });
    if(state.avatar === 'custom') renderAvatars();
    renderCreate();
  }
  async function addFiles(list, kind){
    if(!cosReady){ toast('未配置腾讯云 COS，无法上传', true); return; }
    for(const file of list){
      try { checkFile(file, kind); } catch(e){ toast(e.message, true); continue; }
      if(kind === 'file' && state.mode === 'mindmap'){
        // 脑图模式：仅 TXT / MD / PDF / Word / PPT，最多 1 个（大小上限由 checkFile 按 LIMITS 校验：TXT/MD 2 MB、文档 40 MB）
        const MIND_EXTS = ['txt', 'md', 'pdf', 'doc', 'docx', 'ppt', 'pptx'];
        if(!MIND_EXTS.includes(extOf(file.name))){ toast('脑图参考文件仅支持 TXT、MD、PDF、Word、PPT', true); continue; }
        if(uploads.files.length >= 1){ toast('文字脑图最多上传 1 个参考文件，请先移除已有的', true); continue; }
      }
      if(kind === 'file'){
        const g = groupOf(file.name), n = uploads.files.filter(f => groupOf(f.name) === g).length;
        if(n >= g.max){ toast(`${g.name}最多 ${g.max} 个`, true); continue; }
        if(g.sec){
          const d = await videoSeconds(file);
          if(d && d > g.sec){ toast(`${file.name} 时长 ${Math.round(d)} 秒，参考视频最长 ${g.sec} 秒`, true); continue; }
        }
      }
      const item = {id: ++uid, name: file.name, size: file.size, file};
      if(kind === 'avatar'){
        if(uploads.avatar?.localUrl) URL.revokeObjectURL(uploads.avatar.localUrl);
        item.localUrl = URL.createObjectURL(file); uploads.avatar = item;
      } else if(kind === 'voice'){
        if(playing === 'clone') stopAudio();
        if(uploads.voice?.localUrl) URL.revokeObjectURL(uploads.voice.localUrl);
        item.localUrl = URL.createObjectURL(file); uploads.voice = item;
      } else {
        uploads.files.push(item);
      }
      uploadFile(item, kind, renderUploads);
    }
    renderUploads();
  }
  function findUpload(id){
    id = Number(id);
    if(uploads.avatar?.id === id) return ['avatar', uploads.avatar];
    if(uploads.voice?.id === id) return ['voice', uploads.voice];
    const f = uploads.files.find(x => x.id === id); return f ? ['file', f] : [null, null];
  }
  document.querySelectorAll('[data-drop]').forEach(drop => {
    const kind = drop.dataset.drop, input = drop.querySelector('input');
    input.addEventListener('change', () => { addFiles([...input.files], kind); input.value = ''; });
    drop.addEventListener('dragover', e => { e.preventDefault(); if(cosReady) drop.classList.add('is-over'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('is-over'));
    drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('is-over'); addFiles([...e.dataTransfer.files], kind); });
  });
  [document.querySelector('.st-side'), $('view-create')].forEach(root => root.addEventListener('click', e => {
    const b = e.target.closest('[data-fop]'); if(!b) return;
    e.preventDefault();
    const [kind, item] = findUpload(b.closest('.st-f').dataset.uid); if(!item) return;
    if(b.dataset.fop === 'listen') toggleAudio('clone');
    if(b.dataset.fop === 'retry') uploadFile(item, kind, renderUploads);
    if(b.dataset.fop === 'copy'){
      const done = () => toast('在线地址已复制');
      if(navigator.clipboard?.writeText) navigator.clipboard.writeText(item.url).then(done, () => prompt('复制在线地址', item.url));
      else prompt('复制在线地址', item.url);
    }
    if(b.dataset.fop === 'remove'){
      if(item.localUrl) URL.revokeObjectURL(item.localUrl);
      if(kind === 'avatar'){ uploads.avatar = null; if(onCreate()) pickAvatar(''); }
      else if(kind === 'voice'){ if(playing === 'clone') stopAudio(); uploads.voice = null; }
      else uploads.files = uploads.files.filter(x => x !== item);
      renderUploads();
    }
  }));
  /* 模板提示词：药丸卡片选择后填入内容框，【】为待替换占位，不替换也可直接提交 */
  const TEMPLATES = [
    {name:'通用模板', icon:'<path d="M12 3l2.7 5.8 6.3.9-4.5 4.4 1.1 6.4L12 17l-5.6 3 1.1-6.4L3 9.7l6.3-.9z"/>',
     prompt:'一个【主题/内容类型】讲解视频，使用附件提供的【核心素材：PPT高清截图、LOGO、图表等】作为核心素材，按照【素材原有顺序 / 讲稿顺序】逐页制作镜头，时长【X分钟 / 跟随内容自适应】。风格：【风格关键词，如正式汇报、沉稳大气】，主色根据【PPT色调 / 品牌VI】确定。要求：镜头缓慢推镜/平移，淡入平滑转场，镜头之间穿插【相关写实实拍素材】，画中画融合，数据页面延长停留并配合高亮强调。面向【目标受众】，语气「【语气描述，如亲切自然、像行业专家做介绍】」，每页先概括再展开，重点内容配合高亮讲解，开篇点题【核心主张 / 一句话定位】，结尾做「一段小结」，讲清【总结要点：价值与下一步】。'}
  ];
  function renderTpls(){
    $('stTpls').innerHTML = TEMPLATES.map((t, i) => `
      <button type="button" class="tpl" data-tpl="${i}" role="option" aria-label="模板：${t.name}"><span class="ic" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${t.icon}</svg></span><b>${t.name}</b></button>`).join('');
  }
  function applyTpl(i){
    const t = TEMPLATES[i]; if(!t) return;
    $('stPrompt').value = t.prompt; updateCount(); $('stPrompt').focus();
    toast(`已填入「${t.name}」模板，请把【待填】部分替换为具体内容`);
  }
  $('stTpls').addEventListener('click', e => { const b = e.target.closest('[data-tpl]'); if(b) applyTpl(Number(b.dataset.tpl)); });

  const updateCount = () => {
    const v = $('stPrompt').value;
    $('stCount').textContent = `${v.length} / 6000`;
    const n = (v.match(/__[^_]+__|【[^【】]+】/g) || []).length;   // 模板占位符计数（【】与 __ __ 两种写法），全部替换后提示消失
    $('stTodo').textContent = n ? `${n} 处待填` : '';
    if($('cPrompt').value !== v) $('cPrompt').value = v;   // 创作首页与创作台共用同一份描述
    $('cCount').textContent = $('stCount').textContent; $('cTodo').textContent = $('stTodo').textContent;
  };

  function renderAvatars(){
    const url = uploads.avatar?.localUrl || uploads.avatar?.url || '';
    const customImg = url ? `<img src="${esc(url)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : '';
    $('stAvatars').innerHTML = AVATARS.map(a => `
      <button type="button" class="st-av ${state.avatar===a.id?'is-on':''}" data-id="${a.id}" title="${a.id}">
        <span class="face">${a.n[0]}<img src="${AVATAR_THUMB(a.id)}" alt="${a.n}" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()"></span>${a.n}
      </button>`).join('') + `
      <button type="button" class="st-av ${state.avatar==='custom'?'is-on':''}" data-id="custom" title="使用自己的照片作为临时数字人">
        <span class="face plus">+${customImg}</span>上传形象
      </button>`;
    $('stAvatars').hidden = !state.avatarOn;
    $('stCustomAvatar').hidden = !(state.avatarOn && state.avatar === 'custom');
    $('stAvatarOn').setAttribute('aria-checked', String(state.avatarOn));
    renderCreate();
  }

  /* 试听 */
  const audio = new Audio(); audio.preload = 'none';
  let playing = null;
  function stopAudio(){ audio.pause(); playing = null; renderVoices(); }
  function toggleAudio(id){
    if(playing === id){ stopAudio(); return; }
    let src = VOICE_SAMPLE(id);
    if(id === 'clone'){
      src = uploads.voice?.localUrl || uploads.voice?.url || '';
      if(!src){ toast('请先选择一段录音', true); return; }
    }
    audio.src = src; playing = id; renderVoices();
    audio.play().catch(() => { if(playing === id){ playing = null; renderVoices(); toast('试听音频加载失败，请检查网络', true); } });
  }
  audio.addEventListener('ended', () => { playing = null; renderVoices(); });
  audio.addEventListener('error', () => { if(playing){ playing = null; renderVoices(); toast('试听音频加载失败，请检查网络', true); } });

  const VOICE_IC = {
    auto: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><rect x="3" y="1.5" width="10" height="13" rx="1.5"/><circle cx="8" cy="9.5" r="2.5"/><path d="M8 4.3v.1" stroke-linecap="round" stroke-width="1.8"/></svg>',
    off: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M2 6v4h2.5L8.5 13V3L4.5 6zM11 6.5l3 3M14 6.5l-3 3"/></svg>',
    clone: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" aria-hidden="true"><rect x="5.5" y="1.5" width="5" height="8" rx="2.5"/><path d="M3 7.5a5 5 0 0 0 10 0M8 12.5v2"/></svg>',
    play: '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M5 3.5v9l7.5-4.5z"/></svg>',
    stop: '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><rect x="4.5" y="4.5" width="7" height="7" rx="1"/></svg>'
  };
  // 配音列表：与创作首页一致的行式风格（图标 + 名称/标签/说明 + 试听按钮，选中打勾）
  function renderVoices(){
    const avatarLabel = state.avatar === 'custom' ? '自定义形象' : (avatarName[state.avatar] || '数字人');
    const row = (id, name, desc, icon, o = {}) => `<div class="st-vo ${state.voice === id ? 'is-on' : ''}">
      ${o.listen
        ? `<button type="button" class="ic" data-play="${id}" aria-label="${playing === id ? '停止试听' : '试听'}${name}" title="${playing === id ? '停止试听' : '试听'}">${playing === id ? VOICE_IC.stop : VOICE_IC.play}</button>`
        : `<span class="ic">${icon}</span>`}
      <button type="button" class="pick" data-id="${id}" aria-pressed="${state.voice === id}" ${o.disabled ? 'disabled' : ''}><b>${name}${o.tag ? `<em>${o.tag}</em>` : ''}</b><small>${desc}</small></button>
    </div>`;
    $('stVoices').innerHTML =
      `<div class="st-vo-group">${row('auto', '自动适配', state.avatarOn ? `按内容和「${avatarLabel}」自动匹配` : '按内容智能匹配音色', VOICE_IC.auto)}${state.mode === 'course' ? '' : row('off', '不配音', state.avatarOn ? '使用数字人时需要配音' : '仅保留配乐和音效，适合动效短片', VOICE_IC.off, {disabled: state.avatarOn})}</div>` +
      `<div class="st-vo-sep">预设音色 · 点击左侧按钮可试听</div>` +
      `<div class="st-vo-list">${VOICES.filter(v => v.d).map(v => row(v.id, v.n, v.d, '', {listen: true, tag: /female/.test(v.id) ? '女声' : '男声'})).join('')}</div>` +
      `<div class="st-vo-sep"></div>` +
      row('clone', '克隆我的声音', '上传 10–30 秒清晰人声录音', VOICE_IC.clone);
    $('stClone').hidden = state.voice !== 'clone';
    const lb = document.querySelector('#stCloneState [data-fop="listen"]'); if(lb) lb.textContent = playing === 'clone' ? '■' : '▶';
    renderCreate();
  }
  function syncDuration(){
    $('stDurRange').disabled = state.durAuto;
    $('stDurAuto').setAttribute('aria-checked', String(state.durAuto));
    $('stDurVal').textContent = state.durAuto ? '' : mmss(Number($('stDurRange').value));
    renderCreate();
  }
  function setMode(mode){
    state.mode = mode;
    const course = mode === 'course', mind = mode === 'mindmap';
    document.querySelectorAll('.st-mode').forEach(b => { const on = b.dataset.mode === mode; b.classList.toggle('is-active', on); b.setAttribute('aria-selected', on); });
    if(course && state.voice === 'off') state.voice = 'auto';
    // 文字脑图：无时长/数字人/配音/分辨率/画幅概念，隐藏视频专属参数区；其他模式正常显示
    $('secDur').hidden = mind; $('secAvatar').hidden = mind; $('secVoice').hidden = mind;
    $('stRes').hidden = mind; $('stAspect').hidden = mind; $('stFmts').hidden = !mind;
    $('stGo').textContent = mind ? '生成脑图' : '生成成片';
    $('stDurTip').textContent = course ? '最短 30 秒、最长 7 分钟。自动：讲完整份课件（约每页 20–40 秒）；指定时长较短时只讲前几页。' : '最长 7 分钟，实际时长会有 ±20% 浮动。';
    $('stAvatarTip').textContent = course ? '默认课件在左、讲师在右，不遮挡课件；也可以在描述里写明位置。' : '默认以小窗出现在画面右下角；也可以在描述里写明位置。';
    $('stFileTip').textContent = mind ? '可选：最多上传 1 个文件，TXT / MD ≤ 2 MB，PDF / Word / PPT ≤ 40 MB。上传后描述可留空，自动总结成脑图；也可在下方补充要求（如：只要三级、突出数据）。' : course ? '必填：上传 PPT / PPTX / PDF 主课件，保留原页面逐页讲解；还可附加其他参考素材。' : '可选：课件文档 ≤ 40 MB 最多 5 个、TXT/MD ≤ 2 MB 最多 5 个、图片 ≤ 10 MB 最多 10 张、3D 模型 ≤ 40 MB 最多 3 个、视频 ≤ 200 MB 且 ≤ 600 秒最多 1 个。';
    $('stPrompt').placeholder = mind ? '输入主题或提炼要求。例如：\n软件测试方法的分类；叶子不超过50字，树不超过5层' : course ? '补充讲解语气、受众和重点。例如：面向初二，语气亲切，结尾做一段小结。\n（可留空，默认逐页讲解课件）' : '输入要生成的内容。例如：\n讲解勾股定理，面向初二学生，配一道例题\n做一条 30 秒手机竖屏（9:16）短视频，介绍新品咖啡机的三个卖点\n把上传的文章做成 1 分钟科普视频';
    const badge = document.querySelector('#stBody .monitor-top .badge.is-aspect'); if(badge) badge.textContent = mind ? 'MINDMAP' : state.aspect;
    $('stTpls').hidden = mind;          // 脑图模式不显示模板卡
    $('mmHint').hidden = !mind;         // 输入框下的留空提示
    $('stPrompt').style.height = mind ? '160px' : '';   // 脑图内容框加高
    renderVoices(); if(mind) renderFmts();
  }
  /* 脑图输出格式：Xmind / JSON / XML / YAML 多选，默认 Xmind，至少保留一个 */
  const MINDMAP_FORMATS = ['xmind', 'json', 'xml', 'yaml'];
  const FMT_LABEL = {xmind: 'Xmind', json: 'JSON', xml: 'XML', yaml: 'YAML'};
  function renderFmts(){
    $('stFmts').innerHTML = `<span class="fmt-l">输出格式</span><div class="fmt-row">` + MINDMAP_FORMATS.map(f => `
      <button type="button" class="fmt ${state.formats.includes(f) ? 'is-on' : ''}" data-fmt="${f}" aria-pressed="${state.formats.includes(f)}">${FMT_LABEL[f]}</button>`).join('') + `</div>`;
    renderCreate();
  }
  $('stFmts').addEventListener('click', e => {
    const b = e.target.closest('[data-fmt]'); if(b) toggleFmt(b.dataset.fmt);
  });
  function toggleFmt(f){
    if(state.formats.includes(f)){
      if(state.formats.length === 1){ toast('至少保留一种输出格式', true); return; }
      state.formats = state.formats.filter(x => x !== f);
    } else state.formats.push(f);
    renderFmts();
  }
  function applyInspire(key){
    const t = INSPIRE.find(x => x.key === key) || INSPIRE[Number(key)];
    if(!t) return;
    setMode('free');
    $('stPrompt').value = t.prompt; updateCount(); $(onCreate() ? 'cPrompt' : 'stPrompt').focus();
    toast(`已填入「${t.name}」示例，可修改后生成`);
  }

  /* 画幅切换：16:9 / 9:16，独立于生成模式，两种模式都可用 */
  function setAspect(a){
    state.aspect = a;
    $('stAspect').value = a;
    const badge = document.querySelector('#stBody .monitor-top .badge.is-aspect'); if(badge) badge.textContent = a;
    renderCreate();
  }
  $('stAspect').addEventListener('change', () => setAspect($('stAspect').value));

  document.querySelectorAll('.st-mode').forEach(b => b.addEventListener('click', () => setMode(b.dataset.mode)));
  $('stDurAuto').addEventListener('click', () => { state.durAuto = !state.durAuto; syncDuration(); });
  $('stDurRange').addEventListener('input', syncDuration);
  $('stAvatarOn').addEventListener('click', () => {
    state.avatarOn = !state.avatarOn;
    if(state.avatarOn && state.voice === 'off'){ state.voice = 'auto'; toast('数字人需要配音，已切换为自动适配'); }
    renderAvatars(); renderVoices();
  });
  $('stAvatars').addEventListener('click', e => { const b = e.target.closest('.st-av'); if(!b) return; state.avatar = b.dataset.id; renderAvatars(); });
  $('stGender').addEventListener('click', e => {
    const b = e.target.closest('[data-g]'); if(!b) return;
    state.gender = b.dataset.g;
    $('stGender').querySelectorAll('button').forEach(x => x.classList.toggle('is-on', x === b));
    renderCreate();
  });
  $('stVoices').addEventListener('click', e => {
    const p = e.target.closest('[data-play]');
    if(p){ e.stopPropagation(); toggleAudio(p.dataset.play); return; }
    const b = e.target.closest('.pick'); if(!b || b.disabled) return;
    state.voice = b.dataset.id; renderVoices();
  });
  $('stPrompt').addEventListener('input', updateCount);
  $('stPrompt').addEventListener('keydown', e => { if(e.key === 'Enter' && (e.metaKey || e.ctrlKey)){ e.preventDefault(); submit(); } });
  $('stGo').addEventListener('click', submit);

  /* ---------- 提交 ---------- */
  const hasExt = (u, exts) => new RegExp('\\.(' + exts + ')$', 'i').test(u.split(/[?#]/)[0]);
  function buildPayload(){
    const course = state.mode === 'course', mind = state.mode === 'mindmap';
    let prompt = $('stPrompt').value.trim();
    const pending = [uploads.files, uploads.avatar, uploads.voice].flat().filter(x => x && x.status === 'uploading');
    if(pending.length) throw new Error('还有文件正在上传，请稍候');
    const failed = uploads.files.filter(x => x.status !== 'done');
    if(failed.length) throw new Error('有素材上传失败，请重试或移除：' + failed[0].name);
    const files = uploads.files.map(f => ({url: f.url, name: f.name}));
    if(course && !prompt) prompt = '逐页讲解这份课件';
    // 文字脑图：单文件（TXT/MD/PDF/Word/PPT），prompt 可留空自动总结
    if(mind){
      if(files.length > 1) throw new Error('文字脑图最多上传 1 个参考文件');
      if(files[0] && !hasExt(files[0].name || files[0].url, 'txt|md|pdf|docx?|pptx?')) throw new Error('脑图参考文件仅支持 TXT、MD、PDF、Word、PPT');
      if(!prompt && !files.length) throw new Error('请输入主题或原文，或上传一个 TXT / MD / PDF / Word / PPT 文件');
      return { prompt, type: 0, mode: 3, formats: state.formats.slice(),
               model: $('stModel').value.trim(), appid: $('stAppid').value.trim(),
               callback_url: $('stCallback').value.trim(), task_id: $('stTaskId').value.trim(), files };
    }
    if(!prompt) throw new Error('请先描述要生成的内容，或从右侧选一个灵感场景');
    for(const g of FILE_GROUPS){ const n = files.filter(f => groupOf(f.name || f.url) === g).length; if(n > g.max) throw new Error(`${g.name}最多 ${g.max} 个（当前 ${n} 个）`); }
    if(course && !files.some(f => hasExt(f.name || f.url, 'pptx?|pdf'))) throw new Error('课件讲解须上传 PPT / PPTX / PDF 主课件');
    const data = {
      prompt, type: 0, mode: course ? 2 : 0, aspect: state.aspect,
      resolution: $('stRes').value,
      target_seconds: state.durAuto ? null : Number($('stDurRange').value),
      model: $('stModel').value.trim(), appid: $('stAppid').value.trim(),
      callback_url: $('stCallback').value.trim(), task_id: $('stTaskId').value.trim(),
      files
    };
    if(state.voice === 'off') data.narration = 'off';
    else if(state.voice === 'auto') data.narration = state.avatarOn ? 'on' : '';
    else if(state.voice === 'clone'){
      const v = uploads.voice;
      if(!v || v.status !== 'done') throw new Error(v ? '录音还未上传成功' : '克隆声音须先上传一段 10–30 秒的录音');
      const url = v.url;
      if(!$('stConsent').checked) throw new Error('请勾选确认：录音是本人声音或已获得声音主人授权');
      data.narration = 'on'; data.voice_sample = {url, consent: true};
    } else { data.narration = 'on'; data.voice = state.voice; }
    if(state.avatarOn && state.avatar === 'custom'){
      const a = uploads.avatar;
      if(!a || a.status !== 'done') throw new Error(a ? '形象照片还未上传成功' : '上传形象须先选择一张照片');
      data.avatar_image = {url: a.url};
      if(state.gender) data.avatar_image.gender = state.gender;
    } else if(state.avatarOn) data.avatar = state.avatar;
    return data;
  }
  let submitting = false;
  async function submit(){   // 成功返回 true
    if(submitting) return false;
    let data;
    try { data = buildPayload(); } catch(e){ toast(e.message, true); return false; }
    submitting = true;
    const btn = $('stGo'); btn.classList.add('is-loading'); btn.textContent = '提交中';
    $('cGo').disabled = true; $('cGo').classList.add('is-loading'); $('cGoText').textContent = '提交中';
    try {
      const res = await api('/api/submit', data);
      $('stTaskId').value = '';
      createSubmitted = true;   // 提交成功后，下次回到创作首页用干净的参数开始
      toast('任务已提交：' + res.task_id);
      showTask({task_id: res.task_id, status: res.status || 'PENDING', submitted_at: new Date().toISOString(), request: data, latest_response: res});
      $('stPrompt').value = ''; updateCount();   // 提交成功后清空内容框；失败时保留，方便修改重试
      return true;
    } catch(e){ toast(e.message, true); return false; }
    finally { submitting = false; btn.classList.remove('is-loading'); btn.textContent = state.mode === 'mindmap' ? '生成脑图' : '生成成片';
      $('cGo').disabled = false; $('cGo').classList.remove('is-loading'); $('cGoText').textContent = '确定'; }
  }

  /* ---------- 任务状态 ---------- */
  const TERMINAL = ['SUCCEEDED','FAILED','CANCELLED','CANCELED','EXPIRED'];
  const STATUS_CN = {SUCCEEDED:'已完成', FAILED:'失败', CANCELLED:'已取消', CANCELED:'已取消', EXPIRED:'已过期', PENDING:'排队中', QUEUED:'排队中', RUNNING:'生成中', PROCESSING:'生成中', SUBMITTED:'已提交'};
  const statusText = s => STATUS_CN[s] || s || '未知';
  const pillCls = s => s === 'SUCCEEDED' ? 'ok' : (TERMINAL.includes(s) ? 'fail' : (s ? 'run' : ''));
  // 接口返回的 message（如「正在制作视频画面 (Creating video scenes)」、失败原因）；成功时接口只回 success，改显示「已完成」
  const msgOf = r => { const m = typeof r?.message === 'string' ? r.message.trim() : ''; return m && m.toLowerCase() !== 'success' ? m : ''; };
  const pill = s => `<span class="st-pill ${pillCls(s)}"><i></i>${esc(statusText(s))}</span>`;
  // 按请求判断模式：mode 2 = 课件讲解，mode 3 = 文字脑图，其余 = 自由生成；画幅（16:9/9:16）独立于模式，在标签里单独展示
  const modeKey = req => Number(req?.mode) === 2 ? 'course' : Number(req?.mode) === 3 ? 'mindmap' : 'free';
  const modeText = req => ({course: '课件讲解', mindmap: '文字脑图', free: '自由生成'})[modeKey(req)];
  const videoOf = r => { const u = r?.status === 'SUCCEEDED' ? r?.result?.video_url : null; return typeof u === 'string' && /^https:\/\//i.test(u) ? u : null; };
  const expired = r => { const t = r?.result?.video_url_expires_at; return Boolean(t && Date.now() >= Number(t) * 1000 - 60000); };
  // 脑图：查询结果里各格式的下载链接（实时预签名）与统一过期时间 url_expires_at
  const mmUrls = r => { const out = {}; for(const f of MINDMAP_FORMATS){ const u = r?.result?.[f + '_url']; if(typeof u === 'string' && /^https:\/\//i.test(u)) out[f] = u; } return out; };
  const mmExpired = r => { const t = r?.result?.url_expires_at; return Boolean(t && Date.now() >= Number(t) * 1000 - 60000); };
  const mmDone = r => r?.status === 'SUCCEEDED' && Object.keys(mmUrls(r)).length > 0;
  const posterOf = r => { const u = r?.result?.poster_url; return typeof u === 'string' && /^https:\/\//i.test(u) && !expired(r) ? u : ''; };
  async function fresh(row){
    let r = row.latest_response || {};
    const ok = Number(row.request?.mode) === 3 ? (mmDone(r) && !mmExpired(r)) : (videoOf(r) && !expired(r));
    if(ok) return r;
    r = await api('/api/status', {task_id: row.task_id});
    row.latest_response = r; row.status = r.status;
    return r;
  }
  const startAt = row => { const c = row.latest_response?.created_at; return c ? Number(c) * 1000 : (Date.parse(row.submitted_at) || Date.now()); };
  function tagsOf(req){
    if(Number(req?.mode) === 3){
      const t = [modeText(req), (req.formats || ['json']).join(' / ').toUpperCase()];
      const n = req.files?.length || 0; if(n) t.push('文件 × ' + n);
      return t;
    }
    const t = [modeText(req), (req.resolution || '1080p').toUpperCase(), ...((req.aspect === '9:16' || Number(req?.mode) === 1) ? ['9:16'] : []), req.target_seconds ? fmtDur(req.target_seconds) : '时长自动'];
    if(req.avatar) t.push('数字人 · ' + (avatarName[req.avatar] || req.avatar));
    if(req.avatar_image) t.push('数字人 · 自定义形象');
    if(req.narration === 'off') t.push('不配音');
    else if(req.voice_sample) t.push('配音 · 克隆音色');
    else if(req.voice) t.push('配音 · ' + (voiceName[req.voice] || req.voice));
    const n = req.files?.length || (req.file_urls ? String(req.file_urls).split('\n').filter(Boolean).length : 0);
    if(n) t.push('素材 × ' + n);
    return t;
  }

  let current = null, pollTimer = null, tickTimer = null;
  function renderStandby(){
    $('stBody').innerHTML = `
      <div class="st-stage">
        <div class="monitor">
          <div class="monitor-top"><span>SC <b>00</b> · 等待输入</span><span class="mono">00:00:00</span><span class="badge is-aspect">${state.mode === 'mindmap' ? 'MINDMAP' : state.aspect}</span></div>
          <div class="st-screen"><i class="vf tl"></i><i class="vf tr"></i><i class="vf bl"></i><i class="vf br"></i>
            <div class="st-standby"><span class="k"><i></i>STANDBY</span><h3>Every frame counts.</h3>
              <p>${LIVE ? '在左侧选择模式与参数，描述你想要的视频，几分钟后成片会在这里播放。' : '当前为静态预览，运行 python3 tools/vega_motion_web.py 后即可在线生成。'}</p></div>
          </div>
        </div>
        <div class="st-insp">
          <div class="slate"><span class="sc">灵感</span><span class="sc-line"></span><span>从一个场景开始 · 点击填入提示词</span></div>
          <div class="st-grid">${INSPIRE.map((t, i) => `
            <button type="button" class="st-card" data-insp="${t.key}">
              <div class="thumb" style="background-image:url('${t.poster}')"></div>
              <div class="tx"><span class="idx">0${i + 1}</span><h4>${t.name}<small>${t.tag}</small></h4><p>${esc(t.prompt)}</p></div>
            </button>`).join('')}</div>
        </div>
      </div>`;
  }
  $('stBody').addEventListener('click', e => { const c = e.target.closest('[data-insp]'); if(c) applyInspire(c.dataset.insp); });

  function showTask(row){
    current = row;
    clearTimeout(pollTimer); clearInterval(tickTimer);
    renderTask();
    if(!TERMINAL.includes(row.status)){ tickTimer = setInterval(tick, 1000); pollTimer = setTimeout(poll, 8000); }
  }
  async function poll(){
    const row = current; if(!row) return;
    try {
      const r = await api('/api/status', {task_id: row.task_id});
      if(current !== row) return;
      row.latest_response = r; row.status = r.status;
      renderTask();
      if(TERMINAL.includes(r.status)){
        clearInterval(tickTimer);
        toast(r.status === 'SUCCEEDED' ? '成片已生成' : '任务' + statusText(r.status), r.status !== 'SUCCEEDED');
        return;
      }
    } catch(_){ /* 网络抖动时继续轮询 */ }
    if(current === row) pollTimer = setTimeout(poll, 15000);
  }
  const STAGES = [['理解', '正在理解你的创意…'], ['分镜', '正在规划分镜与节奏…'], ['渲染', '渲染引擎正在合成画面…'], ['配音', '正在合成配音、字幕与转场…']];
  function tick(){
    if(!current || TERMINAL.includes(current.status)) return;
    const elapsed = (Date.now() - startAt(current)) / 1000;
    const est = Math.max(240, (current.request?.target_seconds || 90) * 12);   // 经验值：约 10–15 倍目标时长
    const pct = Math.min(95, 100 * (1 - Math.exp(-2.2 * elapsed / est)));
    const lane = document.getElementById('stLane'); if(!lane) return;
    lane.style.setProperty('--p', pct.toFixed(1) + '%');
    document.querySelectorAll('#stTracks .trk').forEach((trk, i) => {
      const a = i * 25, b = Math.min(100, Math.max(0, (pct - a) / 25 * 100));
      trk.querySelector('.seg').style.setProperty('--b', b.toFixed(1) + '%');
      trk.classList.toggle('is-done', b >= 100);
    });
    const stage = STAGES[Math.min(3, Math.floor(pct / 25))];
    $('stStage').textContent = stage[1];
    $('stElapsed').textContent = clock(elapsed);
    $('stTc').textContent = clock(elapsed);
    $('stPct').textContent = Math.round(pct) + '%';
  }
  function renderTask(){
    const row = current, r = row.latest_response || {}, req = row.request || {}, res = r.result || {};
    const s = row.status, done = s === 'SUCCEEDED', failed = TERMINAL.includes(s) && !done, running = !TERMINAL.includes(s);
    const mind = Number(req.mode) === 3;                       // 文字脑图：完成后无 video_url，改展示格式下载卡片
    const err = r.error?.message || (failed ? r.message : '');
    const shortId = String(row.task_id || '').split('-').pop().slice(0, 8).toUpperCase();
    const dur = res.duration ? clock(res.duration) : '00:00:00';
    const mmList = Object.entries(mmUrls(r));
    const mmExp = res.url_expires_at ? new Date(Number(res.url_expires_at) * 1000).toLocaleString('zh-CN', {hour12:false}) : '';
    $('stBody').innerHTML = `
      <div class="st-stage">
        <div class="monitor">
          <div class="monitor-top"><span>SC <b>${esc(shortId || '—')}</b> · ${esc(modeText(req))}</span><span class="mono" id="stTc">${done ? (mind ? 'MINDMAP' : dur) : '00:00:00'}</span><span class="badge">${esc(mind ? 'MINDMAP' : (req.resolution || '1080p').toUpperCase())}</span></div>
          <div class="st-screen ${done && !mind ? 'has-video' : ''}"><i class="vf tl"></i><i class="vf tr"></i><i class="vf bl"></i><i class="vf br"></i>
            ${done && mind ? `
            <div class="st-standby mm-done">
              <span class="k"><i></i>MINDMAP · READY</span>
              <h3>脑图已生成</h3>
              <div class="mm-btns">${mmList.map(([f, u]) => `<button class="btn btn-primary btn-sm" type="button" data-mm="${f}">${f.toUpperCase()} · 打开 / 下载</button>`).join('')}</div>
              <p class="mm-exp">下载链接为实时预签名，有效期至 ${esc(mmExp || '—')}；过期后点「立即刷新状态」重新获取</p>
            </div>` : done ? `<video id="stVideo" controls playsinline preload="metadata" ${posterOf(r) ? `poster="${esc(posterOf(r))}"` : ''}></video>` : `
            <div class="st-standby">
              ${running ? `<span class="k rec"><i></i>RENDERING · <span id="stPct">0%</span></span><div class="big mono" id="stElapsed">00:00:00</div><p id="stStage">正在理解你的创意…</p>`
                        : `<span class="k err"><i></i>${esc(statusText(s))}</span><h3>Take two.</h3><div class="st-err">${esc(err || '任务未成功完成')}${r.error?.code ? '\n错误码：' + esc(r.error.code) : ''}</div>`}
            </div>`}
          </div>
          <div class="hv-dock">
            <div class="hv-meta">
              <span class="hv-tag"><i></i>${done ? (mind ? '脑图已交付' : '成片已交付') : running ? '生成中 · 每 15 秒刷新' : '已结束'}</span>
              <span class="hv-src mono">${esc(row.task_id)}</span>
              <span class="mono hv-clock">${pill(s)}</span>
            </div>
            <div class="hv-tracks" id="stTracks">
              <div class="hv-lane" id="stLane" style="--p:${done ? 100 : 0}%"><i class="hv-fill"></i><i class="hv-ph"></i></div>
              ${STAGES.map((st, i) => `<div class="trk ${done ? 'is-done' : ''}" data-t="${i}"><span class="tk">${st[0]}</span><span class="seg" style="--a:0%;--b:${done ? 100 : 0}%"></span></div>`).join('')}
            </div>
          </div>
        </div>
        <div class="st-info">
          <div>
            <div class="slate" style="margin-bottom:14px"><span class="sc">PROMPT</span><span class="sc-line"></span><span>创作描述</span></div>
            <div class="st-prompt">${esc(req.prompt || '（未填写描述，已自动总结上传的内容）')}</div>
            <div class="st-tags">${tagsOf(req).map(t => `<span>${esc(t)}</span>`).join('')}</div>
            <div class="st-acts">
              ${done && !mind ? `<button class="btn btn-primary btn-sm" type="button" data-act="open">新窗口打开 / 下载</button>` : ''}
              ${running ? `<button class="btn btn-ghost btn-sm" type="button" data-act="refresh">立即刷新状态</button>` : ''}
              ${done && mind && mmExpired(r) ? `<button class="btn btn-ghost btn-sm" type="button" data-act="refresh">重新获取下载链接</button>` : ''}
              <button class="btn btn-ghost btn-sm" type="button" data-act="refill">修改参数再生成</button>
              <button class="btn btn-ghost btn-sm" type="button" data-act="copy">复制任务 ID</button>
              <button class="btn btn-ghost btn-sm" type="button" data-act="new">新建创作</button>
            </div>
          </div>
          <div>
            <div class="slate" style="margin-bottom:6px"><span class="sc">SPEC</span><span class="sc-line"></span><span>${mind ? '脑图信息' : '成片信息'}</span></div>
            <table class="spec-table"><tbody>
              <tr><td>状态</td><td><span class="st-pill st-pill-msg ${pillCls(s)}"><i></i>${esc(msgOf(r) || statusText(s))}</span></td></tr>
              ${mind ? `
              <tr><td>输出格式</td><td><span class="mono">${esc((req.formats || ['json']).join(' / ').toUpperCase())}</span></td></tr>
              <tr><td>链接有效期</td><td><span class="mono">${esc(mmExp || '—')}</span></td></tr>` : `
              <tr><td>时长</td><td><span class="mono">${res.duration ? fmtDur(res.duration) : (req.target_seconds ? '目标 ' + fmtDur(req.target_seconds) : '自动')}</span></td></tr>
              <tr><td>分辨率</td><td><span class="mono">${res.width && res.height ? res.width + ' × ' + res.height : esc((req.resolution || '1080p').toUpperCase())}</span></td></tr>
              <tr><td>配音字数</td><td><span class="mono">${res.usage?.narration_chars ?? '—'}</span></td></tr>`}
              <tr><td>消耗 Tokens</td><td><span class="mono">${res.total_tokens ? Number(res.total_tokens).toLocaleString() : '—'}</span></td></tr>
              <tr><td>提交时间</td><td><span class="mono">${esc(new Date(startAt(row)).toLocaleString('zh-CN', {hour12:false}))}</span></td></tr>
            </tbody></table>
          </div>
        </div>
      </div>`;
    if(done && !mind) attachVideo(row);
    tick();
  }
  async function attachVideo(row){
    try {
      const r = await fresh(row);
      const v = document.getElementById('stVideo');
      if(!v || current !== row) return;
      if(posterOf(r)) v.poster = posterOf(r);
      v.src = videoOf(r) || '';
    } catch(e){ toast('获取视频地址失败：' + e.message, true); }
  }
  $('stBody').addEventListener('click', e => {
    const m = e.target.closest('[data-mm]');
    if(m && current){ openMindmap(current, m.dataset.mm); return; }
    const b = e.target.closest('[data-act]'); if(!b || !current) return;
    const act = b.dataset.act;
    if(act === 'open') openVideo(current);
    if(act === 'refresh'){ clearTimeout(pollTimer); poll(); }
    if(act === 'refill') refill(current);
    if(act === 'copy') navigator.clipboard?.writeText(current.task_id).then(() => toast('已复制任务 ID'), () => toast(current.task_id));
    if(act === 'new'){ current = null; clearTimeout(pollTimer); clearInterval(tickTimer); renderStandby(); location.hash = '#/create'; }
  });
  async function openVideo(row){
    const win = window.open('', '_blank');
    try {
      const url = videoOf(await fresh(row));
      if(!url) throw new Error('视频链接暂不可用，请稍后重新查询');
      if(win){ win.opener = null; win.location.replace(url); } else location.href = url;
    } catch(e){ if(win) win.close(); toast(e.message, true); }
  }
  // 脑图：打开指定格式下载链接；fresh 会重新查询拿实时预签名链接
  async function openMindmap(row, fmt){
    const win = window.open('', '_blank');
    try {
      const url = mmUrls(await fresh(row))[fmt];
      if(!url) throw new Error('该格式暂无下载链接，请稍后重新查询');
      if(win){ win.opener = null; win.location.replace(url); } else location.href = url;
    } catch(e){ if(win) win.close(); toast(e.message, true); }
  }
  // 把任务参数同步到左侧配置区（模式 / 时长 / 数字人 / 配音 / 素材等）
  function fillParams(row){
    const req = row.request || {};
    setMode(modeKey(req));
    if(Number(req.mode) === 3){
      state.formats = Array.isArray(req.formats) && req.formats.length ? req.formats.slice() : ['json'];
      renderFmts();
    }
    setAspect(req.aspect === '9:16' || Number(req.mode) === 1 ? '9:16' : '16:9');   // 兼容历史上 mode 1 的竖屏任务
    $('stPrompt').value = req.prompt || ''; updateCount();
    const asDone = (url, name) => ({id: ++uid, url, name: name || baseName(url), status: 'done'});
    uploads.files = (Array.isArray(req.files) ? req.files : []).filter(f => f?.url).map(f => asDone(f.url, f.name));
    $('stRes').value = req.resolution || '1080p';
    state.durAuto = !req.target_seconds;
    if(req.target_seconds) $('stDurRange').value = req.target_seconds;
    syncDuration();
    state.avatarOn = Boolean(req.avatar || req.avatar_image);
    if(req.avatar) state.avatar = req.avatar;
    if(req.avatar_image){
      state.avatar = 'custom'; uploads.avatar = req.avatar_image.url ? asDone(req.avatar_image.url) : null;
      state.gender = req.avatar_image.gender || '';
      $('stGender').querySelectorAll('button').forEach(x => x.classList.toggle('is-on', x.dataset.g === state.gender));
    }
    renderAvatars();
    state.voice = req.narration === 'off' ? 'off' : (req.voice_sample ? 'clone' : (req.voice || 'auto'));
    uploads.voice = req.voice_sample?.url ? asDone(req.voice_sample.url) : null;
    renderUploads();
    $('stConsent').checked = false;   // 授权需每次重新确认
    renderVoices();
    $('stModel').value = req.model || 'wand-vega-motion-1.0-lite';
    $('stAppid').value = req.appid || '';
    $('stCallback').value = req.callback_url || '';
    $('stTaskId').value = '';         // 每次提交须使用新的任务 ID
  }
  function refill(row){
    createSubmitted = false;   // 回填的参数要保留，不在进入创作首页时重置
    fillParams(row);
    if(location.hash !== '#/studio') location.hash = '#/studio';
    toast('已填入该任务的参数，可修改后重新提交');
  }

  /* ---------- 任务管理 ---------- */
  let rows = [], filter = 'all';
  async function loadHistory(){
    if(!LIVE){ rows = []; renderTable('当前为静态预览，未连接本机服务'); return; }
    try {
      const data = await api('/api/history');
      rows = data.rows || [];
      renderTable();
    } catch(e){ renderTable('历史加载失败：' + e.message); }
  }
  // 全量统计：各模式任务数与已完成视频的总分钟数（脑图无时长，只计个数）
  function updateStats(){
    const el = $('tkStats');
    if(!rows.length){ el.hidden = true; return; }
    const s = {free:{n:0, sec:0}, course:{n:0, sec:0}, mindmap:{n:0, sec:0}};
    rows.forEach(r => { const k = modeKey(r.request); if(!s[k]) return; s[k].n++; s[k].sec += Number(r.latest_response?.result?.duration) || 0; });
    el.hidden = false;
    el.textContent = ['free', 'course', 'mindmap'].map(k =>
      modeText({mode: k === 'free' ? 0 : k === 'course' ? 2 : 3}) + ' ' + s[k].n + ' 个' + (k === 'mindmap' ? '' : ' · ' + Math.round(s[k].sec / 60) + ' 分钟')
    ).join(' ｜ ');
  }
  function renderTable(msg){
    const list = rows.filter(r => filter === 'all' || modeKey(r.request) === filter);
    $('tkCount').textContent = `${list.length} TASKS`;
    updateStats();
    const head = `<div class="tk-tr th"><span>预览</span><span>内容</span><span>模式</span><span>状态</span><span class="h-time">提交时间</span><span class="h-ops" style="text-align:right">操作</span></div>`;
    if(!list.length){
      $('tkTable').innerHTML = head + `<div class="tk-empty"><span class="serif">Nothing on the timeline.</span>${esc(msg || '暂无任务 · 在「视频生成」里提交后会出现在这里')}</div>`;
      return;
    }
    $('tkTable').innerHTML = head + list.map(r => {
      const i = rows.indexOf(r), resp = r.latest_response || {};
      const t = r.submitted_at ? new Date(r.submitted_at) : null;
      const poster = posterOf(resp);
      const d = resp.result?.duration;
      const bg = poster ? `background-image:url('${esc(poster)}')` : '', dur = d ? `<span class="d">${mmss(d)}</span>` : '';
      // 已完成的任务点缩略图打开成片 / 脑图
      const mind = modeKey(r.request) === 'mindmap', tip = mind ? '打开脑图' : '打开成片';
      const thumb = r.status === 'SUCCEEDED'
        ? `<button class="tk-thumb is-link" type="button" data-row="${i}" data-op="view" title="${tip}" aria-label="${tip}：${esc((r.request?.prompt || r.task_id || '').slice(0, 40))}" style="${bg}"><span class="go" aria-hidden="true">${mind ? '脑图' : '▶'}</span>${dur}</button>`
        : `<span class="tk-thumb" style="${bg}">${dur}</span>`;
      return `<div class="tk-tr">
        ${thumb}
        <div style="min-width:0"><div class="tk-p" title="${esc(r.request?.prompt)}">${esc(r.request?.prompt || '—')}</div><div class="tk-id">${esc(r.task_id)}</div></div>
        <span>${modeText(r.request)}</span>
        <span>${pill(r.status)}</span>
        <span class="tk-time">${t && !isNaN(t) ? t.toLocaleString('zh-CN', {hour12:false}) : '—'}</span>
        <div class="tk-ops">
          ${r.status === 'SUCCEEDED' ? '' : `<button class="btn btn-ghost" type="button" data-row="${i}" data-op="view">详情</button>`}
          ${r.status === 'SUCCEEDED' ? `<button class="btn btn-ghost" type="button" data-row="${i}" data-op="refill">编辑</button>` : ''}
          <button class="btn btn-ghost" type="button" data-row="${i}" data-op="del">删除</button>
        </div></div>`;
    }).join('');
  }
  $('tkTable').addEventListener('click', async e => {
    const b = e.target.closest('[data-op]'); if(!b) return;
    const row = rows[Number(b.dataset.row)]; if(!row) return;
    const op = b.dataset.op;
    if(op === 'view'){ location.hash = '#/studio'; fillParams(row); showTask(row); }
    if(op === 'refill') refill(row);
    if(op === 'del') showDel(row);
  });
  /* 删除确认弹窗：提醒不可恢复，提供下载后再删除 */
  let delRow = null;
  function showDel(row){ delRow = row; $('delModal').hidden = false; }
  function hideDel(){ $('delModal').hidden = true; delRow = null; }
  function dlUrlOf(row){
    const r = row.latest_response || {};
    if(Number(row.request?.mode) === 3) return Object.values(mmUrls(r))[0] || null;
    return videoOf(r);
  }
  $('delCancel').addEventListener('click', hideDel);
  $('delDownload').addEventListener('click', () => {
    const u = delRow && dlUrlOf(delRow);
    if(!u){ toast('暂无可下载文件', true); return; }
    const a = document.createElement('a'); a.href = u; a.target = '_blank'; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove();
  });
  $('delConfirm').addEventListener('click', async () => {
    if(!delRow) return;
    const btn = $('delConfirm'), id = delRow.task_id;   // await 之后 e.currentTarget 为 null、delRow 可能已清空，先取出来
    btn.disabled = true;
    try { await api('/api/delete', {task_id: id}); toast('已删除 ' + id); hideDel(); await loadHistory(); }
    catch(err){ toast('删除失败：' + err.message, true); }
    finally { btn.disabled = false; }
  });
  $('tkFilters').addEventListener('click', e => {
    const b = e.target.closest('[data-f]'); if(!b) return;
    filter = b.dataset.f;
    $('tkFilters').querySelectorAll('[data-f]').forEach(x => x.classList.toggle('is-active', x === b));
    renderTable();
  });
  $('tkRefresh').addEventListener('click', loadHistory);
  $('tkLookup').addEventListener('submit', async e => {
    e.preventDefault();
    const id = $('tkLookupId').value.trim();
    if(!id){ toast('请输入任务 ID', true); return; }
    try {
      const r = await api('/api/status', {task_id: id});
      showRaw(r); await loadHistory();
      toast('状态：' + statusText(r.status) + (rows.some(x => x.task_id === id) ? '' : '（非本机提交，未加入历史）'));
    } catch(err){ toast(err.message, true); }
  });
  function showRaw(obj){ $('tkRawPre').textContent = JSON.stringify(obj || {}, null, 2); $('tkRaw').hidden = false; $('tkRaw').scrollIntoView({behavior:'smooth', block:'nearest'}); }
  $('tkRawClose').addEventListener('click', () => { $('tkRaw').hidden = true; });

  /*__CREATE_JS__*/

  /* ---------- 服务状态 & 初始化 ---------- */
  async function checkCos(){
    if(!LIVE){ cosReady = false; renderUploads(); return; }
    try { const c = await api('/api/config'); cosReady = c.cos; cosMissing = c.cosMissing || []; cosHint = c.hint || ''; cosError = ''; }
    catch(e){ cosReady = false; cosError = e.message || String(e); console.warn('[COS 配置读取失败]', cosError); }
    renderUploads();
  }
  async function checkService(){
    const el = $('stSvc');
    if(!LIVE){ el.className = 'svc err'; el.lastChild.textContent = '静态预览'; return; }
    try {
      const data = await api('/api/history');
      el.className = 'svc ok'; el.lastChild.textContent = '本机服务已连接';
      const latest = (data.rows || [])[0];
      if(latest && !TERMINAL.includes(latest.status) && !current) showTask(latest);   // 继续跟踪未完成任务
    } catch(_){ el.className = 'svc err'; el.lastChild.textContent = '本机服务异常'; }
  }
  renderAvatars(); renderTpls(); setMode('free'); syncDuration(); updateCount(); renderStandby();
  route(); checkService(); checkCos();
  /* ---------- 底部 CTA 集锦：进入视口才加载播放，离开暂停；减少动态效果时只显示封面 ---------- */
  const reel = document.getElementById('ctaReel');
  if(reel && !matchMedia('(prefers-reduced-motion: reduce)').matches && 'IntersectionObserver' in window){
    new IntersectionObserver(([en]) => {
      if(en.isIntersecting){ if(reel.preload === 'none'){ reel.preload = 'auto'; reel.load(); } reel.play().catch(() => {}); }
      else reel.pause();
    }, {rootMargin: '200px 0px'}).observe(reel);
  }

  /* ---------- 特效库竖版视频（公式推导、流程图生长、时间轴、柱状竞速）：所在分类可见时播放，切到该分类或点重播时从头开始 ---------- */
  document.querySelectorAll('.fx-cell-video video').forEach(fxVideo => {
    const demo = fxVideo.closest('.fx-demo');
    let inView = false;
    const sync = (restart) => {
      const on = inView && demo.classList.contains('is-active') && !matchMedia('(prefers-reduced-motion: reduce)').matches;
      if(on){ if(restart) fxVideo.currentTime = 0; fxVideo.play().catch(() => {}); } else fxVideo.pause();
    };
    if('IntersectionObserver' in window) new IntersectionObserver(([en]) => { inView = en.isIntersecting; sync(false); }, {threshold: .2}).observe(fxVideo);
    document.querySelectorAll('.fx-tab').forEach(t => t.addEventListener('click', () => setTimeout(() => sync(true), 0)));
    document.getElementById('fxReplay')?.addEventListener('click', () => setTimeout(() => sync(true), 0));
  });

  /* ---------- 特效库 01–06：每个分类都循环播放 ----------
     视频自带 loop；转场/粒子/3D 本身是无限动画；
     文字动效和数据可视化里只播一次的 CSS 动画、数字滚动，按周期从头重放。 */
  (() => {
    const stageEl = document.querySelector('.fx-stage'); if(!stageEl) return;
    const LOOP = {typo: 5500, data: 5000};
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let inView = false, timer = 0;
    const count = el => {
      const target = parseFloat(el.dataset.count), dur = parseInt(el.dataset.dur || '1400', 10), t0 = performance.now();
      (function tick(now){
        const p = Math.min(1, (now - t0) / dur);
        el.textContent = Math.round(target * (1 - Math.pow(1 - p, 4))).toLocaleString('en-US');
        if(p < 1) requestAnimationFrame(tick);
      })(t0);
    };
    // 摘掉 is-active、强制回流、再加回：里面依赖 .is-active 的 CSS 动画就会从头开始
    const replay = () => {
      const d = stageEl.querySelector('.fx-demo.is-active'); if(!d) return;
      d.classList.remove('is-active'); void d.offsetWidth; d.classList.add('is-active');
      d.querySelectorAll('[data-count]').forEach(count);
    };
    const schedule = () => {
      clearInterval(timer); timer = 0;
      const d = stageEl.querySelector('.fx-demo.is-active');
      const ms = d && LOOP[d.dataset.fx];
      if(ms && inView && !reduced && !document.hidden) timer = setInterval(replay, ms);
    };
    if('IntersectionObserver' in window) new IntersectionObserver(([en]) => { inView = en.isIntersecting; schedule(); }, {threshold: .2}).observe(stageEl);
    document.addEventListener('visibilitychange', schedule);
    document.querySelectorAll('.fx-tab').forEach(t => t.addEventListener('click', () => setTimeout(schedule, 0)));
    document.getElementById('fxReplay')?.addEventListener('click', () => setTimeout(() => { replay(); schedule(); }, 0));
  })();

  /* ---------- 合作模式卡片：打开申请表时预选对应模式 ---------- */
  document.querySelectorAll('[data-coop]').forEach(b => b.addEventListener('click', () => {
    const sel = document.querySelector('select[name="access"]');
    if(sel) sel.value = b.dataset.coop;
  }));

  /* ---------- 深色 / 浅色切换（默认浅色，记在 localStorage） ---------- */
  const themeBtn = document.getElementById('themeToggle');
  function applyTheme(t){
    document.documentElement.dataset.theme = t;
    const m = document.querySelector('meta[name="theme-color"]'); if(m) m.content = t === 'dark' ? '#0f141a' : '#f5f6f8';
    if(themeBtn){ const label = t === 'dark' ? '切换到浅色' : '切换到深色'; themeBtn.title = label; themeBtn.setAttribute('aria-label', label); }
  }
  applyTheme(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
  themeBtn?.addEventListener('click', () => {
    const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    applyTheme(t); try { localStorage.setItem('vm-theme', t); } catch(_){}
  });

  window.VegaStudio = {buildPayload, state, uploads};   // 调试用
})();
