  /* ================================================================
     创作首页 #/create：与创作台共用 state / uploads / 提交逻辑，
     这里只负责另一套界面；点「确定」把参数带到 #/studio，由创作台提交。
     每次进入都从空白开始，不保留上次或其他任务的参数。
     （由 build.py 插入 app.js 的闭包内）
     ================================================================ */
  const CR_COPY = {
    free:    {attach: '添加素材', ph: '输入要生成的内容，例如：\n讲解勾股定理，面向初二学生，配一道例题。\n把上传的文章做成 1 分钟科普视频。'},
    course:  {attach: '添加课件', ph: '添加课件，描述你希望的讲解方式。\n例如：按页讲解勾股定理，最后带学生完成一道例题。'},
    mindmap: {attach: '添加文档', ph: '输入主题或添加文档，描述你想生成的脑图。\n例如：整理勾股定理的定义、证明方法和典型例题，生成三级脑图。'}
  };
  const CR_TPLS = [
    {mode: 'free', name: '科普短视频', prompt: '制作一条 1 分钟科普短视频，讲解月亮为什么有圆缺：依次展示新月、上弦月、满月和下弦月，用动画演示月球绕地球公转时被太阳照亮部分的变化，结尾用一句话小结。面向初中生，语气亲切。'},
    {mode: 'course', name: '数学微课', prompt: '按页讲解这份勾股定理课件：先用图形引出直角三角形三边关系，再推导 a² + b² = c²，重点步骤高亮强调，最后带学生完成一道例题并小结。面向初二学生，语速适中、语气亲切。'},
    {mode: 'mindmap', name: '课堂笔记脑图', prompt: '把课堂笔记整理成三级脑图：主题为勾股定理，一级分支包括定义、证明方法、典型例题和易错点，每个叶子节点不超过 30 字，突出重点公式。'}
  ];
  const CR_FMT = {xmind: 'XMind', json: 'JSON', xml: 'XML', yaml: 'YAML'};
  const CR_IC = {
    auto: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><rect x="3" y="1.5" width="10" height="13" rx="1.5"/><circle cx="8" cy="9.5" r="2.5"/><path d="M8 4.3v.1" stroke-linecap="round" stroke-width="1.8"/></svg>',
    off: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M2 6v4h2.5L8.5 13V3L4.5 6zM11 6.5l3 3M14 6.5l-3 3"/></svg>',
    clone: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" aria-hidden="true"><rect x="5.5" y="1.5" width="5" height="8" rx="2.5"/><path d="M3 7.5a5 5 0 0 0 10 0M8 12.5v2"/></svg>',
    play: '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M5 3.5v9l7.5-4.5z"/></svg>',
    stop: '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><rect x="4.5" y="4.5" width="7" height="7" rx="1"/></svg>',
    none: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m6 18 12-12"/></svg>'
  };
  const onCreate = () => !$('view-create').hidden;

  // 内容变了才重绘，并保留键盘焦点（按 data-k 找回）
  function paint(el, html){
    if(el._html === html) return;
    const k = el.contains(document.activeElement) ? document.activeElement.dataset.k : null;
    el.innerHTML = el._html = html;
    if(k) el.querySelector(`[data-k="${k}"]`)?.focus({preventScroll: true});
  }
  const press = (root, fn) => root.querySelectorAll('button').forEach(b => { const on = fn(b); b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on); });

  function renderCreate(){
    const mode = state.mode, course = mode === 'course', mind = mode === 'mindmap';
    $('cPrompt').placeholder = CR_COPY[mode].ph;
    $('cAttachText').textContent = CR_COPY[mode].attach;
    $('cFileInput').multiple = !mind;
    $('cFileInput').accept = mind ? '.txt,.md,.pdf,.doc,.docx,.ppt,.pptx' : $('stFileInput').accept;
    document.querySelectorAll('.cr-mode').forEach(b => { const on = b.dataset.mode === mode; b.classList.toggle('is-active', on); b.setAttribute('aria-pressed', on); });
    document.querySelectorAll('.cr-dd').forEach(d => { d.hidden = (d.dataset.dd === 'fmt') !== mind; });
    // 画幅 / 时长
    const sec = Number($('stDurRange').value);
    $('cSpecText').innerHTML = state.aspect + (state.durAuto ? '' : `<span class="sep">|</span>${fmtDur(sec)}`);
    press($('cAspect'), b => b.dataset.v === state.aspect);
    $('cDurAuto').setAttribute('aria-checked', String(state.durAuto));
    $('cDurVal').textContent = state.durAuto ? '' : fmtDur(sec);
    $('cDurRange').value = sec; $('cDurRange').classList.toggle('is-auto', state.durAuto);
    $('cDurRange').setAttribute('aria-valuetext', state.durAuto ? '自动' : fmtDur(sec));
    $('cDurTip').textContent = course ? '最短 30 秒、最长 7 分钟。自动：讲完整份课件（约每页 20–40 秒）；指定时长较短时只讲前几页' : '最长 7 分钟，实际时长会有 ±20% 浮动';
    // 数字人
    const custom = uploads.avatar, face = custom?.localUrl || custom?.url || '';
    const useCustom = state.avatarOn && state.avatar === 'custom';
    $('cAvatarText').textContent = !state.avatarOn ? '数字人' : useCustom ? '自定义形象' : avatarName[state.avatar];
    $('cAvatarTip').textContent = course ? '默认课件在左、讲师在右，可在提示词中指定位置' : '默认显示在画面右下角，可在提示词中指定位置';
    const av = (id, name, inner, on) => `<button type="button" class="cr-av ${on ? 'is-on' : ''}" data-av="${id}" data-k="av-${id}" aria-pressed="${on}"><span class="face">${inner}</span>${name}</button>`;
    paint($('cAvatars'), av('', '不使用', CR_IC.none, !state.avatarOn)
      + AVATARS.map(a => av(a.id, a.n, `${a.n[0]}<img src="${AVATAR_THUMB(a.id)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">`, state.avatarOn && state.avatar === a.id)).join('')
      + (custom ? av('custom', '我的形象', `我<img src="${esc(face)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">`, useCustom) : ''));
    $('cAvatarCustom').hidden = !(useCustom && custom);
    $('cAvatarState').innerHTML = custom ? fileRow(custom, {thumb: face}) : '';
    press($('cGender'), b => b.dataset.g === state.gender);
    // 配音
    $('cVoiceText').textContent = {auto: '自动配音', off: '不配音', clone: '我的声音'}[state.voice] || voiceName[state.voice];
    const vo = (id, name, desc, icon, o = {}) => `<div class="cr-vo ${state.voice === id ? 'is-on' : ''}">${o.listen
        ? `<button type="button" class="ic" data-listen="${id}" data-k="ls-${id}" aria-label="${playing === id ? '停止试听' : '试听'}${name}">${playing === id ? CR_IC.stop : CR_IC.play}</button>`
        : `<span class="ic">${icon}</span>`}<button type="button" class="pick" data-vo="${id}" data-k="vo-${id}" aria-pressed="${state.voice === id}" ${o.disabled ? 'disabled' : ''}><b>${name}${o.tag ? `<em>${o.tag}</em>` : ''}</b><small>${desc}</small></button></div>`;
    paint($('cVoiceTop'), vo('auto', '自动适配', '按内容智能匹配音色', CR_IC.auto)
      + (course ? '' : vo('off', '不配音', state.avatarOn ? '使用数字人时需要配音' : '仅保留配乐和音效，适合动效短片', CR_IC.off, {disabled: state.avatarOn})));
    paint($('cVoices'), VOICES.filter(v => v.d).map(v => vo(v.id, v.n, v.d, '', {listen: true, tag: /female/.test(v.id) ? '女声' : '男声'})).join(''));
    paint($('cVoiceClone'), vo('clone', '克隆我的声音', '上传 10–30 秒清晰人声录音', CR_IC.clone));
    $('cClone').hidden = state.voice !== 'clone';
    $('cCloneUp').textContent = uploads.voice ? '更换录音文件' : '选择录音文件';
    $('cCloneState').innerHTML = uploads.voice ? fileRow(uploads.voice, {listen: true}) : '';
    $('cConsent').checked = $('stConsent').checked;
    // 脑图格式
    const f = state.formats;
    $('cFmtText').textContent = '输出 ' + (CR_FMT[f[0]] || f[0]) + (f.length > 1 ? ` 等 ${f.length} 种` : '');
    paint($('cFmts'), Object.entries(CR_FMT).map(([k, n]) => `<button type="button" class="cr-fmt ${f.includes(k) ? 'is-on' : ''}" data-fm="${k}" data-k="fm-${k}" aria-pressed="${f.includes(k)}">${n}</button>`).join(''));
    // 附件
    $('cFiles').innerHTML = uploads.files.map(x => fileRow(x)).join('');
  }

  // 清空附件并把参数恢复默认（切换模式时用）；输入文字不动
  function resetParams(){
    if(playing) stopAudio();
    uploads.files = [];
    Object.assign(state, {durAuto: true, avatarOn: true, avatar: 'f_teacher', gender: '', voice: 'auto', formats: ['xmind']});
    $('stDurRange').value = 105; $('stConsent').checked = false;
    $('stGender').querySelectorAll('button').forEach(x => x.classList.toggle('is-on', !x.dataset.g));
    setAspect('16:9'); syncDuration(); renderAvatars(); renderUploads();
  }
  function switchMode(mode){
    if(mode === state.mode) return;
    closePop();
    const had = uploads.files.length;
    resetParams(); setMode(mode);
    if(had) toast('已切换模式，附件和参数已重置');
  }
  // 全部恢复成初始状态：模式、文字、附件、数字人照片、录音和高级设置都清空
  function resetAll(){
    uploads.avatar = null; uploads.voice = null;
    resetParams(); setMode('free');
    $('stPrompt').value = ''; updateCount();
    $('stRes').value = '1080p'; $('stModel').value = 'wand-vega-motion-1.0-lite';
    ['stAppid', 'stCallback', 'stTaskId'].forEach(id => { $(id).value = ''; });
  }
  function enterCreate(){ resetAll(); renderCreate(); }
  // 把创作首页填好的参数同步到创作台（模式/画幅/时长/数字人/配音/素材/脑图格式/描述）
  function syncStudioUI(){
    setMode(state.mode);
    setAspect(state.aspect);
    syncDuration();
    renderAvatars(); renderVoices(); renderUploads();
    if(state.mode === 'mindmap') renderFmts();
    updateCount();
  }

  /* 下拉面板：同一时间只开一个；点外面或按 Esc 关闭 */
  function closePop(refocus){
    const b = document.querySelector('.cr-dd>.cr-btn[aria-expanded="true"]'); if(!b) return;
    b.setAttribute('aria-expanded', 'false'); b.nextElementSibling.hidden = true;
    if(playing) stopAudio();
    if(refocus) b.focus();
  }
  document.querySelectorAll('.cr-dd>.cr-btn').forEach(b => b.addEventListener('click', () => {
    const open = b.getAttribute('aria-expanded') === 'true';
    closePop();
    if(!open){ b.setAttribute('aria-expanded', 'true'); b.nextElementSibling.hidden = false; }
  }));
  // 用捕获阶段判断：面板内的点击可能触发重绘，冒泡到 document 时原节点已不在 DOM 里
  document.addEventListener('pointerdown', e => { if(!e.target.closest('.cr-dd')) closePop(); }, true);
  document.addEventListener('keydown', e => { if(e.key === 'Escape' && onCreate()) closePop(true); });

  $('cModes').addEventListener('click', e => { const b = e.target.closest('[data-mode]'); if(b) switchMode(b.dataset.mode); });
  $('cTpls').addEventListener('click', e => {
    const b = e.target.closest('[data-ctpl]'); if(!b) return;
    const t = CR_TPLS[Number(b.dataset.ctpl)];
    switchMode(t.mode);
    $('stPrompt').value = t.prompt; updateCount();
    window.scrollTo({top: 0, behavior: 'smooth'}); $('cPrompt').focus({preventScroll: true});
    toast(`已填入「${t.name}」模板${t.mode === 'course' ? '，请再添加 PPT / PDF 课件' : ''}`);
  });

  $('cAspect').addEventListener('click', e => { const b = e.target.closest('[data-v]'); if(b) setAspect(b.dataset.v); });
  $('cDurAuto').addEventListener('click', () => { state.durAuto = !state.durAuto; syncDuration(); });
  $('cDurRange').addEventListener('input', () => { state.durAuto = false; $('stDurRange').value = $('cDurRange').value; syncDuration(); });

  function pickAvatar(id){
    state.avatarOn = Boolean(id); if(id) state.avatar = id;
    if(state.avatarOn && state.voice === 'off'){ state.voice = 'auto'; toast('数字人需要配音，已切换为自动适配'); }
    renderAvatars(); renderVoices();
  }
  $('cAvatars').addEventListener('click', e => { const b = e.target.closest('[data-av]'); if(b) pickAvatar(b.dataset.av); });
  $('cGender').addEventListener('click', e => { const b = e.target.closest('[data-g]'); if(b) $('stGender').querySelector(`[data-g="${b.dataset.g}"]`).click(); });
  $('cPopVoice').addEventListener('click', e => {
    const l = e.target.closest('[data-listen]'); if(l){ toggleAudio(l.dataset.listen); return; }
    const b = e.target.closest('[data-vo]'); if(b){ state.voice = b.dataset.vo; renderVoices(); }
  });
  $('cConsent').addEventListener('change', () => { $('stConsent').checked = $('cConsent').checked; });
  $('cFmts').addEventListener('click', e => { const b = e.target.closest('[data-fm]'); if(b) toggleFmt(b.dataset.fm); });

  // 选文件：上传形象后自动选用；录音沿用克隆声音
  const picker = (btn, input, kind) => {
    $(btn).addEventListener('click', () => { if(cosReady) $(input).click(); else addFiles([], kind); });
    $(input).addEventListener('change', async () => {
      const list = [...$(input).files]; $(input).value = '';
      const before = uploads.avatar;
      await addFiles(list, kind);
      if(kind === 'avatar' && uploads.avatar && uploads.avatar !== before) pickAvatar('custom');
    });
  };
  picker('cAttach', 'cFileInput', 'file'); picker('cAvatarUp', 'cAvatarInput', 'avatar'); picker('cCloneUp', 'cCloneInput', 'voice');
  $('cPanel').addEventListener('dragover', e => { if([...e.dataTransfer.types].includes('Files')){ e.preventDefault(); $('cPanel').classList.add('is-over'); } });
  $('cPanel').addEventListener('dragleave', e => { if(!$('cPanel').contains(e.relatedTarget)) $('cPanel').classList.remove('is-over'); });
  $('cPanel').addEventListener('drop', e => { if(!e.dataTransfer.files.length) return; e.preventDefault(); $('cPanel').classList.remove('is-over'); addFiles([...e.dataTransfer.files], 'file'); });

  $('cPrompt').addEventListener('input', () => { $('stPrompt').value = $('cPrompt').value; updateCount(); });
  $('cPrompt').addEventListener('keydown', e => { if(e.key === 'Enter' && (e.metaKey || e.ctrlKey)){ e.preventDefault(); createGo(); } });
  $('cGo').addEventListener('click', createGo);
  function createGo(){
    closePop();
    if(!$('stPrompt').value.trim()){
      if(!uploads.files.length){ toast(state.mode === 'free' ? '请先描述要生成的内容' : '请先输入内容，或' + CR_COPY[state.mode].attach, true); $('cPrompt').focus(); return; }
      if(state.mode === 'free'){ toast('请补充描述：希望用这些素材生成什么内容', true); $('cPrompt').focus(); return; }
    }
    try { buildPayload(); } catch(e){ toast(e.message, true); $('cPrompt').focus(); return; }
    // 只把参数带入创作台，不在这里生成任务；由创作台的「生成成片 / 生成脑图」按钮提交
    syncStudioUI();
    current = null; clearTimeout(pollTimer); clearInterval(tickTimer); renderStandby();
    location.hash = '#/studio';
    toast(state.mode === 'mindmap' ? '参数已带入创作台，点击「生成脑图」开始生成' : '参数已带入创作台，点击「生成成片」开始生成');
  }
