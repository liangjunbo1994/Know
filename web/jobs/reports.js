'use strict';
const $ = id => document.getElementById(id);
const esc = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const pct = (n,d) => d ? (n*100/d).toFixed(1)+'%' : '—';
const count = (rows,predicate) => rows.filter(predicate).length;
const fields = {all:'全文提及',need:'任职要求',work:'岗位职责',plus:'优先项',other:'其他提及'};
const cues=['了解','熟悉','掌握','熟练','精通','经验或实践','可选措辞'];
const nearby=(j,t,k)=>j.wording[k]?.includes(t);
const keys = ['all','need','work','plus'];
const types = {算法:'核心算法',系统:'训练与推理优化',应用:'应用研发'};
const page = document.body.dataset.page;
const params = new URLSearchParams(location.search);
function save(state){
  for(const [key,value] of Object.entries(state)) {
    if(value)params.set(key,value);else params.delete(key);
  }
  history.replaceState(null,'','?'+params.toString());
}
function link(path,options){
  return '../'+path+'/?'+esc(new URLSearchParams(options).toString());
}
const get = (name,allowed,fallback) => allowed.includes(params.get(name))?params.get(name):fallback;
const labels = (job,field) => field==='all'?job.skills:job.sections[field];
const hit = (job,term,field='all') => labels(job,field).includes(term);
const value = (rows,term,field) => count(rows,j=>hit(j,term,field));
const line = (n,total) => `<i class="meter" aria-hidden="true"><i style="width:${total?n*100/total:0}%"></i></i>`;
const select = (id,label,items,current) => `<select id="${id}" aria-label="${label}">${items.map(([key,text])=>
  `<option value="${esc(key)}"${key===current?' selected':''}>${esc(text)}</option>`).join('')}</select>`;
const desc = (a,b) => b[1]-a[1] || a[0].localeCompare(b[0],'zh');
const sorted = values => {
  const m=new Map();
  for(const v of values)m.set(v,(m.get(v)||0)+1);
  return [...m].sort(desc);
};
function csvFile(filename,headers,rows){
  const csv=[headers,...rows].map(row=>row.map(x=>'"'+String(x).replaceAll('"','""')+'"').join(',')).join('\r\n');
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));
  a.download=filename+'.csv';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}

function report(data,{guide,tracks,lessons,jdScope}){
  const jobs=data.jobs.filter(j=>j.state==='完整 JD');
  const core=jobs.filter(j=>j.kind==='算法');
  const terms=Object.keys(guide);
  const family=new Map(Object.entries(data.groups).flatMap(([g,items])=>items.map(k=>[k,g])));
  const technical=k=>!['方向词','研究与成果','工程与业务实践'].includes(family.get(k));
  const groups = new Map([['核心算法',core],['应用研发',jobs.filter(j=>j.kind==='应用')],
    ['训练与推理优化',jobs.filter(j=>j.kind==='系统')],['全部岗位',jobs]]);
  if(jdScope)groups.set(jdScope.name,core.filter(j=>jdScope.categories.includes(j.cat)));
  for(const k of Object.keys(tracks))if(!groups.has(k))groups.set(k,core.filter(j=>j.cat===k));
  for(const [cat,n] of sorted(groups.get('应用研发').map(j=>j.cat))) {
    if(n>0)groups.set(cat+' · 应用',jobs.filter(j=>j.kind==='应用'&&j.cat===cat));
  }
  for(const [e] of sorted(core.map(j=>j.exp)))groups.set(e+' · 算法',core.filter(j=>j.exp===e));
  const scopes=[...groups].map(([key,rows])=>[key,key+' · '+rows.length+' 岗']);
  const scopeNames=[...groups.keys()];
  const course=id=>id?`<a class="course" href="../../#read-${id}">延伸阅读　${esc(lessons[id])} ↗</a>`:'';
  const sample=rows=>rows.length<10?`<p class="caution">样本仅 ${rows.length} 岗，比例容易受单个职位影响，建议结合下方岗位逐条查看。</p>`:'';
  const skillLink=(term,scope)=>link('skills',{skill:term,scope});
  const skillAnchor=(term,scope)=>`<a href="${skillLink(term,scope)}">${esc(term)}</a>`;
  const tabs=(id,fieldsToShow,chosen,fn=k=>fields[k])=>`<div class="report-tabs" id="${id}">${fieldsToShow.map(k=>
    `<button data-key="${esc(k)}" aria-pressed="${chosen===k}">${esc(fn(k))}</button>`).join('')}</div>`;
  function setTabs(id,action){
    for(const button of $(id).querySelectorAll('button'))button.onclick=()=>action(button.dataset.key);
  }
  const filters=(id,current)=>select(id,'技能类别',[['','全部类别'],['tech','技术与工具'],...Object.keys(data.groups).map(k=>[k,k])],current);
  const inFamily=(k,group)=>!group||(group==='tech'?technical(k):family.get(k)===group);
  const aliases={llm:'大模型',agent:'智能体',rl:'强化学习',nlp:'自然语言处理',cv:'视觉',prompt:'提示词',embedding:'Embedding',finetuning:'微调',评估:'评测与评估',agentic:'智能体',检索增强:'RAG',向量化:'Embedding',服务器:'部署',torch:'PyTorch',大语言模型:'大模型',对齐:'偏好对齐',论文:'论文与会议',实验:'实验设计',communication:'沟通协作'};
  const match=(term,q)=>{
    q=q.trim().toLowerCase();
    return term.toLowerCase().includes(q)||term===aliases[q];
  };
  $('stamp').textContent='北京 · BOSS 直聘 · '+data.checked+' · 不含实习岗';
  $('methodText').textContent=`北京列表共 ${data.total} 个详情 ID，已获取 ${data.full} 份正文。排除 ${data.search.excluded} 条非目标记录与 ${data.jobs.length-jobs.length} 条入选历史记录，剩 ${core.length} 个核心算法、${groups.get('应用研发').length} 个应用研发、${groups.get('训练与推理优化').length} 个训练与推理系统岗位。样本受检索词和详情可得性影响，无法推算全市实时招聘总量。`;

  // 完整显示筛选后岗位的结构化标签，在每一处标出匹配的是哪一段。
  function jobList(rows,scope,highlight=[],heading='对应岗位'){
    let shown=6;
    const el=$('job-list');
    function paint(){
      const tags=list=>list.map(t=>highlight.includes(t)?`<mark>${esc(t)}</mark>`:skillAnchor(t,scope)).join('、');
      const cards=rows.slice(0,shown).map(j=>{
        const where=highlight.map(term=>{
          const parts=Object.keys(fields).slice(1).filter(k=>hit(j,term,k)).map(k=>fields[k]).join('、');
          const words=cues.filter(k=>nearby(j,term,k)).join('、');
          return [term,parts+(words?'　邻近措辞「'+words+'」':'')];
        });
        const title=where.length?where.map(([term,s])=>esc(term)+' · '+s).join('　 /　 '):
          '任职要求　'+(j.sections.need.slice(0,4).map(esc).join('、')||'未提取到独立要求标签');
        return `<details class="evidence"><summary><span><b>${esc(j.company)}</b>　${esc(j.title)}<small>${esc(j.loc)}　·　${esc(j.exp)}　·　${esc(j.edu)}　·　${esc(j.pay)}</small><em>${title}</em></span></summary>
          <div>${Object.keys(fields).slice(1).map(k=>j.sections[k].length?`<p><strong>${fields[k]}</strong> ${tags(j.sections[k])}</p>`:'').join('')}
          <a class="source" href="${esc(j.url)}" target="_blank" rel="noreferrer">在 BOSS 直聘查看该岗位 ↗</a></div></details>`;
      }).join('');
      el.innerHTML=`<div class="subheading"><h2>${esc(heading)}</h2><small>${rows.length} 岗 · ${new Set(rows.map(j=>j.company)).size} 家招聘单位</small></div>
        <p class="caption">展开职位核对技能所在段落。原文保存在本地，岗位状态以招聘平台为准。</p>
        ${cards||'<p class="empty">当前条件下没有岗位。</p>'}
        ${shown<rows.length?`<button id="more-roles">再看 ${Math.min(10,rows.length-shown)} 个岗位　↓</button>`:''}`;
      if($('more-roles'))$('more-roles').onclick=()=>{
        const open=[...el.querySelectorAll('details')].map(d=>d.open);
        shown+=10;paint();
        [...el.querySelectorAll('details')].forEach((d,i)=>d.open=!!open[i]);
      };
    }
    paint();
  }

  function skillsPage(){
    let cue=get('cue',cues,'');
    let scope=get('scope',scopeNames,'核心算法'),term=get('skill',terms,'PyTorch');
    let field=get('field',Object.keys(fields),'all'),pair=get('pair',terms,''),group='',rank=keys.includes(field)?field:'all';
    $('context').innerHTML='<label>分析范围 '+select('scope','分析范围',scopes,scope)+'</label>';
    $('view').innerHTML=`<div class="report-grid">
      <aside class="directory"><div class="subheading"><h2>技能索引</h2><small id="term-total"></small></div>
      <input id="lookup" type="search" placeholder="搜索技能，如 RAG、SFT" aria-label="搜索技能">
      <div class="sort-row">${filters('family',group)}${select('rank','技能排序',keys.map(k=>[k,fields[k]+'排序']),rank)}</div>
      <div class="index-caption"><span>技能名称</span><span id="rank-header"></span></div><div id="term-list"></div></aside>
      <div class="reading"><div id="skill" aria-live="polite"></div><section id="job-list"></section></div></div>`;
    const directory=$('term-list');
    function list(reveal=false){
      const rows=groups.get(scope);
      const matches=terms.filter(t=>match(t,$('lookup').value)&&inFamily(t,group))
        .map(t=>[t,value(rows,t,rank)]).sort(desc);
      $('rank-header').textContent=fields[rank]+' · 岗数';
      $('term-total').textContent=matches.length+' 项';
      directory.innerHTML=matches.map(([t,n])=>`<button data-term="${esc(t)}" aria-pressed="${t===term}"><span>${esc(t)}</span>${line(n,rows.length)}<b>${n}</b></button>`).join('')||'<p class="empty">无匹配技能，请更换关键词或类别。</p>';
      const chosen=directory.querySelector('[aria-pressed=true]');
      if(reveal&&chosen) {
        const height=chosen.offsetHeight;
        const before=Math.floor(directory.clientHeight/height/2);
        directory.scrollTop=chosen.offsetTop+height<=directory.clientHeight ? 0 : Math.max(0,chosen.offsetTop-before*height);
      }
      for(const b of directory.querySelectorAll('button'))b.onclick=()=>{
        term=b.dataset.term;field='all';pair=cue='';list();detail();
        if(matchMedia('(max-width:800px)').matches)$('skill').scrollIntoView();
      };
    }
    function detail(){
      const rows=groups.get(scope);
      const found=rows.filter(j=>hit(j,term)),n=found.length;
      if(pair===term||!found.some(j=>hit(j,pair)))pair='';
      const [intro,exercise,lesson]=guide[term];
      const positions=Object.keys(fields).map(k=>{
        const total=value(found,term,k);
        return `<button class="position" data-field="${k}" aria-pressed="${field===k}"><span>${fields[k]}</span>${line(total,rows.length)}<b>${total}</b><small>${pct(total,rows.length)}</small></button>`;
      }).join('');
      const wordCounts=cues.map(k=>[k,count(found,j=>nearby(j,term,k))]).filter(([,total])=>total);
      if(!wordCounts.some(([k])=>k===cue))cue='';
      const selected=found.filter(j=>hit(j,term,field)&&(!cue||nearby(j,term,cue)));
      const mentions=value(found,term,field);
      const cross=sorted(selected.flatMap(j=>j.skills).filter(k=>k!==term&&technical(k))).slice(0,8);
      const breakdown=['核心算法','应用研发','训练与推理优化'].map(s=>{
        const cohort=groups.get(s),v=value(cohort,term);
        return `<a class="cohort" href="${skillLink(term,s)}"><span>${s}</span>${line(v,cohort.length)}<b>${v} / ${cohort.length}</b><small>${pct(v,cohort.length)}</small></a>`;
      }).join('');
      if(!cross.some(([key])=>key===pair))pair='';
      const filtered=selected.filter(j=>!pair||hit(j,pair));
      $('skill').innerHTML=`<div class="skill-title"><div><small>${esc(family.get(term))}　 /　${esc(scope)}</small><h2>${esc(term)}</h2></div>
        <div class="score"><b>${pct(mentions,rows.length)}</b><small>${fields[field]} · ${mentions} / ${rows.length} 岗</small></div></div>
        ${sample(rows)}${n?'':'<p class="caution">该范围没有命中此标签。下面是技能说明，不能据此推断招聘要求。</p>'}
        <p class="lead">${esc(intro)}</p><div class="practice"><strong>项目里怎么证明</strong><p>${esc(exercise)}</p>${course(lesson)}</div>
        <div class="two-panels">
          <section><h3>在 JD 的哪个位置出现</h3><p>占所选 ${rows.length} 岗的比例，点击筛选下方岗位。</p>${positions}</section>
          <section><h3>三类岗位的提及率</h3><p>按各类全部正文独立计算，点击切换范围。</p>${breakdown}</section>
        </div>
        <p class="fine">各段可重叠。要求段含并列可选项，不能直接当作硬性条件。</p>
        ${wordCounts.length?`<section class="co-skills"><h3>招聘方用了哪些词</h3>
        <p>统计 ${n} 份提及该技能的 JD。匹配同一短句中技能前最近的动词，以及经验、实践或任选等措辞。点击可单独看对应岗位。</p>
        <div class="chips">${wordCounts.map(([k,v])=>`<button data-cue="${k}" aria-pressed="${cue===k}">${k} <b>${v}</b></button>`).join('')}</div>
        <p class="fine">每岗可出现多个词。并列技能可能共用动词，未出现这些词的岗位不计入本栏。</p></section>`:''}
        ${selected.length?`<section class="co-skills"><h3>同一岗位还会提到什么</h3>
        <p>以当前${cue?'措辞「'+cue+'」':fields[field]}命中 ${esc(term)} 的 ${selected.length} 份 JD 为分母。选择第二项，筛选全文同时提及两项的岗位。</p>
        <div class="chips">${cross.map(([k,v])=>`<button data-pair="${esc(k)}" aria-pressed="${pair===k}">${esc(k)} <b>${v}</b></button>`).join('')||'暂无技术共现'}</div></section>`:''}
        ${field!=='all'||pair||cue?`<div class="chosen">${cue?'措辞「'+cue+'」':fields[field]} · ${esc(term)}${pair?'　+ 全文 · '+esc(pair):''}<button id="unpair">清除筛选 ×</button></div>`:''}`;
      for(const b of $('skill').querySelectorAll('[data-field]'))b.onclick=()=>{field=b.dataset.field;cue=pair='';detail()};
      for(const b of $('skill').querySelectorAll('[data-cue]'))b.onclick=()=>{cue=cue===b.dataset.cue?'':b.dataset.cue;field='all';pair='';detail()};
      for(const b of $('skill').querySelectorAll('[data-pair]'))b.onclick=()=>{pair=pair===b.dataset.pair?'':b.dataset.pair;detail()};
      if($('unpair'))$('unpair').onclick=()=>{field='all';cue=pair='';detail()};
      jobList(filtered,scope,[term,pair].filter(Boolean));
      save({scope,skill:term,field,pair,cue});
    }
    $('scope').onchange=e=>{scope=e.target.value;field='all';cue=pair='';list(true);detail()};
    $('family').onchange=e=>{
      group=e.target.value;$('lookup').value='';list();directory.scrollTop=0;
      if(!inFamily(term,group)&&directory.firstElementChild?.dataset.term){
        term=directory.firstElementChild.dataset.term;field='all';pair=cue='';list();detail();
      }
    };
    $('rank').onchange=e=>{rank=e.target.value;list();directory.scrollTop=0};
    $('lookup').oninput=()=>{list();directory.scrollTop=0};
    $('lookup').onkeydown=e=>{if(e.key==='Enter')directory.querySelector('button')?.click()};
    detail();list(true);
    if(scope===jdScope?.name&&field==='need'&&matchMedia('(max-width:800px)').matches)$('skill').scrollIntoView();
  }

  function tracksPage(){
    let name=get('track',Object.keys(tracks),'大模型'),rank='all',filter='',limit=10;
    const menu=Object.keys(tracks);
    $('context').innerHTML=select('track','主方向',menu.map(k=>[k,k+' · '+groups.get(k).length+' 岗']),name);
    $('view').innerHTML=`<div class="report-grid">
      <aside class="directory tracks"><h2>核心算法方向</h2><div id="track-list"></div></aside>
      <div class="reading"><div id="track-head"></div>
        <section class="ranking"><div class="subheading"><h2>技能分布</h2><button id="download">导出 CSV ↓</button></div>
        <p class="caption">按列标题排序。点击技能看具体要求和对应岗位，单岗可同时命中多个段落。</p>
        <div class="sort-row">${filters('category','')}<input type="search" id="find-tag" placeholder="筛选技能" aria-label="筛选技能"></div>
        <div id="ranked"></div></section>
        <div id="track-practice"></div><section id="job-list"></section>
      </div></div>`;
    function table(){
      const rows=groups.get(name);
      const items=terms.filter(t=>inFamily(t,filter)&&match(t,$('find-tag').value))
        .map(t=>[t,...keys.map(k=>value(rows,t,k))]).filter(a=>a[1]);
      const col=keys.indexOf(rank)+1;
      items.sort((a,b)=>b[col]-a[col]||desc(a,b));
      $('ranked').innerHTML=`<div class="rank-row rank-head"><span>技能 · ${items.length} 项</span>${keys.map(k=>`<button data-sort="${k}" aria-pressed="${rank===k}">${k==='all'?'全文':fields[k]}${rank===k?' ↓':''}</button>`).join('')}</div>
        ${items.slice(0,limit).map(([t,n,...positions])=>`<div class="rank-row">${skillAnchor(t,name)}<span>${n} <small>${pct(n,rows.length)}</small></span>${positions.map((v,i)=>v?`<a class="number" href="${link('skills',{skill:t,scope:name,field:keys[i+1]})}">${v}</a>`:'<span>0</span>').join('')}</div>`).join('')||'<p class="empty">此方向没有匹配的标签。</p>'}
        ${items.length>10?`<button class="more-table" id="expand-rank">${limit===10?'展开全部 '+items.length+' 项 ↓':'收起 ↑'}</button>`:''}`;
      for(const b of $('ranked').querySelectorAll('[data-sort]'))b.onclick=()=>{rank=b.dataset.sort;table()};
      if($('expand-rank'))$('expand-rank').onclick=()=>{limit=limit===10?Infinity:10;table()};
      $('download').disabled=!items.length;
      $('download').onclick=()=>csvFile(name+'技能分布',['方向','样本数','技能','全文提及','任职要求','岗位职责','优先项','全文提及率'],
        items.map(row=>[name,rows.length,...row,pct(row[1],rows.length)]));
    }
    function change(next){
      name=next;rank='all';filter='';limit=10;$('track').value=name;
      $('category').value=$('find-tag').value='';
      draw();window.scrollTo(0,0);
    }
    function draw(){
      const {title,intro,exercise,lesson,tasks}=tracks[name];
      const rows=groups.get(name);
      const algo=rows[0].kind==='算法',role=algo?'核心算法':'独立岗位类型';
      const opposite=name==='智能体'?'智能体 · 应用':name==='大模型'?'智能体':'大模型';
      $('track-list').innerHTML=menu.map(k=>`${k==='应用研发'?'<h3>其他岗位类型</h3>':''}
        <button data-track="${esc(k)}" aria-pressed="${k===name}"><span>${esc(k)}</span><b>${groups.get(k).length}</b></button>`).join('');
      for(const b of $('track-list').querySelectorAll('button'))b.onclick=()=>change(b.dataset.track);
      const span=algo?`占核心算法岗 ${pct(rows.length,core.length)}`:'独立统计';
      $('track-head').innerHTML=`<div class="skill-title"><div><small>${role}　 /　${esc(name)}</small><h2>${esc(title)}</h2></div>
        <div class="score"><b>${rows.length} 岗</b><small>${span}</small></div></div>
        <p class="lead">${esc(intro)}</p>${sample(rows)}
        <div class="track-meta"><span>招聘单位 <b>${new Set(rows.map(j=>j.company)).size} 家</b></span>
        <span>标注硕士 <b>${count(rows,j=>j.edu==='硕士')} 岗</b></span><span>标注 3–5 年 <b>${count(rows,j=>j.exp==='3-5年')} 岗</b></span>
        <a href="${link('compare',{a:name,b:opposite})}">与其他岗位对比 →</a></div>
        <h2>工作内容与能力拆解</h2><p class="caption">按 JD 归纳任务，数字为本方向全文提到该标签的岗位数。点击标签可看对应职位。</p>
        <div class="tasks">${tasks.map(([heading,copy,tags],i)=>`<section>
          <span>0${i+1}</span><div><h3>${esc(heading)}</h3><p>${esc(copy)}</p>
          <div class="chips">${tags.map(t=>[t,value(rows,t)]).filter(([,v])=>v).map(([t,v])=>`<a href="${skillLink(t,name)}">${esc(t)} <b>${v}</b></a>`).join('')}</div>
          </div></section>`).join('')}</div>`;
      $('track-practice').innerHTML=`<div class="practice"><strong>项目练习建议</strong><p>${esc(exercise)}</p>${course(lesson)}</div>`;
      table();jobList(rows,name,[],'本方向岗位');save({track:name});
    }
    $('track').onchange=e=>change(e.target.value);
    $('category').onchange=e=>{filter=e.target.value;limit=10;table()};
    $('find-tag').oninput=()=>{limit=10;table()};
    draw();
  }

  function comparePage(){
    let a=get('a',scopeNames,'智能体'),b=get('b',scopeNames,'智能体 · 应用');
    let field=get('field',keys,'all'),sort='gap',group='',limit=15;
    const pairs=[['智能体算法与应用','智能体','智能体 · 应用'],['大模型与智能体','大模型','智能体'],
      ['算法与训练系统','核心算法','训练与推理优化'],['3–5 年与 5–10 年','3-5年 · 算法','5-10年 · 算法']];
    $('context').innerHTML='<button id="download">导出对比 CSV ↓</button>';
    $('view').innerHTML=`<div class="presets"><small>常用对比</small>${pairs.map(([label],i)=>`<button data-preset="${i}">${label}</button>`).join('')}</div>
      <div class="compare-pick">
        <label><strong>A</strong>${select('left','对比范围 A',scopes,a)}</label>
        <button id="swap" aria-label="交换两个范围">⇄</button>
        <label><strong>B</strong>${select('right','对比范围 B',scopes,b)}</label>
      </div>
      <p id="overlap"></p>
      <div class="compare-tools"><div id="compare-fields"></div><div class="sort-row">${filters('category','')}
      ${select('sort','差异排序',[['gap','差距最大'],['both','共同高频'],['a','A 组优先'],['b','B 组优先']],sort)}
      <input type="search" id="find-tag" placeholder="筛选技能" aria-label="筛选技能"></div></div>
      <div id="delta" aria-live="polite"></div>
      <p class="caption">横条按各组岗位占比绘制，范围 0–100%。差值为 A 组占比减 B 组占比，按原始比例计算后四舍五入。点组内数字查看该组命中岗位。</p>
      <div id="compare-table"></div>`;
    function draw(){
      const left=groups.get(a),right=groups.get(b),n=left.length,m=right.length;
      $('left').value=a;$('right').value=b;
      const common=count(left,j=>right.includes(j));
      $('overlap').textContent=(common?`两组重合 ${common} 岗。`:'')+(Math.min(n,m)<10?'有一组不足 10 岗，个别样本会明显影响比例。':'')+'单独的方向名指核心算法岗。经验按列表标注分组。';
      for(const btn of $('view').querySelectorAll('[data-preset]')){
        const [,x,y]=pairs[+btn.dataset.preset];
        btn.setAttribute('aria-pressed',x===a&&y===b);
      }
      $('compare-fields').innerHTML=tabs('segments',keys,field);
      setTabs('segments',k=>{field=k;limit=15;draw()});
      const rows=terms.filter(t=>inFamily(t,group)&&match(t,$('find-tag').value)).map(t=>{
        const x=value(left,t,field),y=value(right,t,field);
        return {t,x,y,d:(x/n-y/m)*100,shared:Math.min(x/n,y/m)};
      }).filter(r=>r.x||r.y);
      const order={gap:r=>Math.abs(r.d),a:r=>r.x/n,b:r=>r.y/m,both:r=>r.shared}[sort];
      rows.sort((u,v)=>order(v)-order(u)||v.x+v.y-u.x-u.y||u.t.localeCompare(v.t,'zh'));
      const leader=rows[0];
      const abs=r=>Math.abs(r.d).toFixed(1);
      const delta=r=>(r.d>0?'+':'')+r.d.toFixed(1);
      $('delta').innerHTML=leader?
        `<b>${esc(leader.t)}</b><span>A 组 ${leader.x}/${n}（${pct(leader.x,n)}），B 组 ${leader.y}/${m}（${pct(leader.y,m)}）。${Math.abs(leader.d)<0.05?'两组占比相同。':(leader.d>0?'A':'B')+' 组高 '+abs(leader)+' 个百分点。'}</span>`:'没有匹配的技能，请调整关键词或分组。';
      const cell=(term,scope,v,size)=>`<a class="side" href="${link('skills',{scope,skill:term,field})}">${line(v,size)}<b>${pct(v,size)}</b><small>${v} / ${size}</small></a>`;
      $('compare-table').innerHTML=`<div class="comp-row comp-head"><span>技能 · ${rows.length}</span><span>A　${esc(a)}</span><span>B　${esc(b)}</span><span>差值 / 百分点</span></div>`+
        rows.slice(0,limit).map(r=>`<div class="comp-row"><span>${skillAnchor(r.t,r.x?a:b)}<small>${esc(family.get(r.t))}</small></span>
        ${cell(r.t,a,r.x,n)}${cell(r.t,b,r.y,m)}<b class="${r.d>0?'higher':r.d<0?'lower':''}">${delta(r)}</b></div>`).join('')+
        (rows.length>15?`<button class="more-table" id="all-comp">${limit===15?'展开全部 '+rows.length+' 项 ↓':'收起 ↑'}</button>`:'');
      if($('all-comp'))$('all-comp').onclick=()=>{limit=limit===15?Infinity:15;draw()};
      $('download').disabled=!rows.length;
      $('download').onclick=()=>csvFile('岗位对比-'+a+'-'+b,['技能','位置','A 组','A 样本数','A 岗位数','A 占比','B 组','B 样本数','B 岗位数','B 占比','差值（百分点）'],
        rows.map(r=>[r.t,fields[field],a,n,r.x,pct(r.x,n),b,m,r.y,pct(r.y,m),r.d.toFixed(1)]));
      save({a,b,field});
    }
    for(const button of $('view').querySelectorAll('[data-preset]'))button.onclick=()=>{
      [,a,b]=pairs[+button.dataset.preset];limit=15;
      $('find-tag').value=group=$('category').value='';sort=$('sort').value='gap';draw();
    };
    $('left').onchange=e=>{a=e.target.value;limit=15;draw()};
    $('right').onchange=e=>{b=e.target.value;limit=15;draw()};
    $('swap').onclick=()=>{[a,b]=[b,a];draw()};
    $('sort').onchange=e=>{sort=e.target.value;draw()};
    $('category').onchange=e=>{group=e.target.value;limit=15;draw()};
    $('find-tag').oninput=()=>{limit=15;draw()};
    draw();
  }
  ({skills:skillsPage,tracks:tracksPage,compare:comparePage})[page]();
}
Promise.all(['data.json','guide.json'].map(async name=>{
  const response=await fetch('../'+name);
  if(!response.ok)throw Error(response.status);
  return response.json();
})).then(([data,book])=>report(data,book)).catch(error=>{
  console.error(error);
  $('view').textContent='报告加载失败，请刷新页面重试。';
});
