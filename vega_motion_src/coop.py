# ---- 接入方式 → 三种合作模式（由 build.py exec，共享 src / rep） ----
_a = src.index('<section id="access">'); _b = src.index('</section>', _a) + len('</section>')
COOP = [
    ('A', '内容交付', 'Managed', False, [
        ('交付内容', '承担数字人视频的策划制作、工程化渲染与成片交付。'),
        ('客户权责', '提供需求说明、脚本或文稿、参考素材与出镜人物肖像授权，并审核定稿。'),
        ('适用', '有明确的视频产出需求，但缺少制作人力或数字人技术能力，需要短期内快速产出精品内容。'),
        ('计费', '按项目 / 按成片分钟数结算。')]),
    ('B', '平台服务', 'Platform', True, [
        ('交付内容', '提供平台制作能力及丰富模板，配套操作培训、标准运维与技术支持。'),
        ('客户权责', '客户团队自主完成脚本撰写、素材上传、数字人选型、内容编排与渲染输出，自主管理视频资产。'),
        ('适用', '已有内容团队，需要持续、批量生产视频，并希望自主把控节奏与迭代。'),
        ('计费', '许可使用费 / 订阅费，或按量计费；可选配培训与维保服务包。')]),
    ('C', '共建运营', 'Co-build', False, [
        ('交付内容', '基于流金平台做私有化部署、品牌换标、界面定制与能力模块选配，支撑客户打造自有品牌的视频生产系统。'),
        ('客户权责', '提供部署环境与定制需求，参与验收。'),
        ('适用', '对数据安全与自主可控有要求，希望对外展示自有技术成果，或需要长期自研迭代的机构与企业。'),
        ('计费', '定制开发费 + 部署实施费 + 知识产权授权或转让对价，可约定分期与验收节点。')]),
]
def _card(i, m):
    k, name, en, hot, rows = m
    dl = ''.join(f'<div><dt>{t}</dt><dd>{d}</dd></div>' for t, d in rows)
    tag = f'MODE {k} · 推荐' if hot else f'MODE {k}'
    cls = 'coop-card reveal' + (' is-hot' if hot else '')
    btn = 'btn btn-sm ' + ('coop-btn-hot' if hot else 'btn-ghost')
    return (f'      <article class="{cls}" style="--i:{i}"><div class="coop-k mono">{tag}</div>'
            f'<h3>{name}<small>{en}</small></h3><dl>{dl}</dl>'
            f'<button class="{btn}" type="button" data-open-apply data-coop="{name}">咨询{name}</button></article>\n')
_section = (
    '<section id="access">\n  <div class="wrap">\n    <div class="sect-head reveal">\n'
    '      <div class="slate"><span class="sc">SC 06</span><span class="sc-line"></span><span>Partnership</span></div>\n'
    '      <h2>三种合作模式，<em>按需选择。</em></h2>\n'
    '      <p class="lead">从开放平台能力，到代为制作交付，再到私有化共建，按团队能力与内容需求选择最合适的合作方式。</p>\n'
    '    </div>\n    <div class="coop-grid">\n'
    + ''.join(_card(i, m) for i, m in enumerate(COOP))
    + '    </div>\n  </div>\n</section>')
src = src[:_a] + _section + src[_b:]
rep('<label class="field"><span>接入方式倾向</span><select name="access"><option>暂不确定，希望团队建议</option><option>Token API（大模型调用方式）</option><option>批量 API（表格与素材批量生成）</option></select></label>',
    '<label class="field"><span>合作模式倾向</span><select name="access"><option>暂不确定，希望团队建议</option><option>内容交付</option><option>平台服务</option><option>共建运营</option></select></label>')
rep("access:'接入方式倾向'", "access:'合作模式倾向'")
