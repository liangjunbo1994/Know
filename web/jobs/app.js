'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const pct = (a,b) => b ? (100*a/b).toFixed(1)+'%' : '—';
const fields = {work:'岗位职责', need:'任职要求', plus:'优先项', other:'其他提及'};
function counts(list) {
  const m = new Map();
  for(const name of list) m.set(name,(m.get(name)||0)+1);
  return [...m].sort((a,b)=>b[1]-a[1] || a[0].localeCompare(b[0],'zh'));
}
function options(id,label,values) {
  $(id).add(new Option(label,''));
  for(const v of new Set(values)) $(id).add(new Option(v,v));
}
function monthly(j) {
  const m = j.pay.match(/^(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)K/i);
  return m && [+m[1],+m[2]];
}
function median(values) {
  const v=values.sort((a,b)=>a-b), i=Math.floor(v.length/2);
  return v.length%2?v[i]:(v[i-1]+v[i])/2;
}
const past = j => ['已关闭','已过期'].includes(j.state);
const sourceMatch = {all:()=>true,full:j=>j.state==='完整 JD',past};
const kinds = {算法:'核心算法',应用:'应用研发',系统:'训练与推理系统'};
function init({jobs,total,summary,sources,date,checked,full,groups,search}, {guide}) {
  const current=jobs.filter(sourceMatch.full), topics=new Set(groups['方向词']);
  const byKind=kind=>current.filter(j=>j.kind===kind);
  const history=jobs.length-current.length;
  const core=byKind('算法'), llm=core.filter(j=>j.cat==='大模型');
  const agent=kind=>byKind(kind).filter(j=>j.cat==='智能体');
  const hits=(rows,term,field)=>rows.filter(j=>(field?j.sections[field]:j.skills).includes(term)).length;
  const highlight=(link,category,title,caption)=>'<a href="'+link+'"><small>'+category+' <span>↗</span></small><strong>'+title+'</strong><p>'+caption+'</p></a>';
  $('highlights').innerHTML=
    highlight('skills/?skill=PyTorch','技能详解','PyTorch 在要求里多常见？',core.length+' 个核心算法岗，'+hits(core,'PyTorch','need')+' 个在任职要求中提到。')+
    highlight('tracks/?track=大模型','方向画像','大模型岗要会哪些训练方法？',llm.length+' 个大模型算法岗，'+hits(llm,'强化学习')+' 个提到强化学习。')+
    highlight('compare/','需求对比','智能体算法和应用有何差别？','比较 '+agent('算法').length+' 个算法岗与 '+agent('应用').length+' 个应用岗的技能需求。');
  const nonTech=new Set([...topics,...groups['研究与成果'],...groups['工程与业务实践']]);
  $('stamp').textContent='BOSS 直聘 · '+date+' 至 '+checked;
  $('total').textContent=byKind('算法').length;
  $('split').textContent='共 '+current.length+' 个岗位可分析，含应用和系统岗';
  $('progress').textContent=full+' / '+total+' 份正文 · '+pct(full,total);
  $('fill').style.width=pct(full,total);
  $('audit').textContent='缺正文 '+(total-full)+' 份　复核剔除 '+search.excluded+' 岗　入选后失效 '+history+' 岗';
  const terms=Object.entries(search.terms);
  const searchTitle=terms.length+' 组 · '+terms.flatMap(([,v])=>v).length+' 个检索词与筛选过程';
  $('showSearch').textContent=searchTitle+' ↓';
  $('showSearch').onclick=()=>{
    const hide=$('searchInfo').hidden=!$('searchInfo').hidden;
    $('showSearch').setAttribute('aria-expanded',!hide);
    $('showSearch').textContent=hide?searchTitle+' ↓':'收起检索词 ↑';
  };
  $('scopeNote').textContent=search.pages+' 个列表页共 '+search.cards+' 条记录，按详情 ID 去重后剩 '+search.unique+' 条。其中 '+search.beijing+' 条标记北京，再合并早期独有的 '+search.previous+' 条，共 '+total+' 条。取得 '+full+' 份正文，按职责等条件排除 '+(search.excluded-search.internships-search.unverifiedType)+' 岗，再排除 '+search.internships+' 个实习岗及 '+search.unverifiedType+' 个用工性质待核实的岗位。扣除 '+history+' 个已关闭或过期的入选岗位，剩 '+current.length+' 岗。';
  const review=search.rechecked, old=Object.values(review).reduce((a,b)=>a+b,0);
  $('recheck').textContent='首轮未入选的 '+old+' 岗中，复核了 '+(old-review.待匹配)+' 份正文。按职责找回算法 '+review.算法+' 岗、应用 '+review.应用+' 岗和系统 '+review.系统+' 岗（含历史），仍排除 '+review.排除+' 岗，另有 '+review.待匹配+' 岗未匹配。优先补查旧样本会影响分布。';
  $('terms').innerHTML=terms.map(([g,words])=>'<dt>'+esc(g)+'</dt><dd>'+esc(words.join('、'))+'</dd>').join('');
  $('industryNote').textContent='北京列表中 '+summary.行业待核实+' 岗行业待核实。互联网与单位性质可重合，末列为单位性质待核实。';
  options('owner','单位性质',['民企','国央企','科研院所','待核实']);
  options('sector','全部行业',['互联网','其他已知行业','待核实']);
  options('edu','全部学历',jobs.map(j=>j.edu));
  options('exp','全部经验',jobs.map(j=>j.exp));
  options('mode','技术与工具',[...Object.keys(groups),'全部标签']);
  let kind='算法',cat='',skill='',field='all',more=false,page=1,filtered=[];
  const lens=[...document.querySelectorAll('[data-field]')];
  function matrix(current) {
    const columns=['互联网','民企','国央企','科研院所','待核实'];
    const row=(name,set)=>[name,set.length,...columns.map(v=>set.filter(j=>(v==='互联网'?j.industry:j.own)===v).length)];
    const rows=[['范围','合计',...columns],['筛选前列表',total,...columns.map(k=>summary[k])],
      row('核心算法',byKind('算法')),row('应用研发',byKind('应用')),row('训推系统',byKind('系统')),row('当前筛选',current)];
    $('matrix').innerHTML=rows.map((r,i)=>r.map((v,k)=>{
      const tag=i&&k?'b':'small';
      return '<'+tag+(i===rows.length-1?' class="focus"':'')+'>'+v+'</'+tag+'>';
    }).join('')).join('');
  }
  function bars(id,entries,n,selected,choose) {
    const el=$(id);
    const scroll=el.scrollTop;
    el.innerHTML=entries.map(([k,v])=>'<button class="bar" aria-pressed="'+(selected===k)+'"><span>'+esc(k)+'</span><i><em style="width:'+pct(v,n)+'"></em></i><b>'+v+'</b><small>'+pct(v,n)+'</small></button>').join('')||'<p class="empty">无匹配记录，请调整筛选条件。</p>';
    el.scrollTop=scroll;
    [...el.querySelectorAll('button')].forEach((b,i)=>{b.onclick=()=>{choose(entries[i][0]===selected?'':entries[i][0]);render()}});
  }
  function profile(rows) {
    const pay=rows.map(monthly).filter(Boolean);
    $('profileBase').textContent=rows.length+' 个岗位';
    $('salaryNote').textContent='月薪上下限分别取中位数，样本 '+pay.length+' 个。';
    const entry=(text,val)=>'<div><b>'+esc(val)+'</b><small>'+text+'</small></div>';
    $('profile').innerHTML=entry('月薪区间中位数',pay.length?median(pay.map(x=>x[0]))+'–'+median(pay.map(x=>x[1]))+'K':'—')+
      entry('学历标为硕士',pct(rows.filter(j=>j.edu==='硕士').length,rows.length))+
      entry('经验标为 3–5 年',pct(rows.filter(j=>j.exp==='3-5年').length,rows.length));
  }
  const labels=j=>field==='all'?j.skills:j.sections?.[field]||[];
  function inspector(key,rows) {
    const el=$('insight');
    el.hidden=!key;
    if(!key){el.replaceChildren();return;}
    const found=rows.filter(j=>labels(j).includes(key));
    const complete=found.filter(j=>j.sections);
    const together=counts(complete.flatMap(j=>j.skills).filter(k=>k!==key&&!nonTech.has(k))).slice(0,5);
    const distribution=Object.entries(fields).filter(([id])=>id!=='other'||complete.some(j=>j.sections.other.includes(key))).map(([id,name])=>name+' <b>'+complete.filter(j=>j.sections[id].includes(key)).length+'</b>').join('　');
    const group=Object.keys(groups).find(k=>groups[k].includes(key))||'技术标签';
    el.innerHTML='<div><small>'+esc(group)+' · '+found.length+' 岗提及</small><h2>'+esc(key)+'</h2>'+
      '<p>'+esc(guide[key][0])+'</p><a class="guide-link" href="skills/?skill='+encodeURIComponent(key)+'&scope='+encodeURIComponent(kind==='系统'?'训练与推理优化':kind==='应用'?(cat?cat+' · 应用':'应用研发'):kind?(cat||'核心算法'):'全部岗位')+'">查看技能详解 ↗</a> '+
      '<a href="#list" id="inspectJobs">'+(skill?'查看已筛选岗位':'筛选这 '+found.length+' 个岗位')+' ↓</a></div>'+
      '<div><h3>出现位置 <small>完整描述 '+complete.length+' 份，可重叠</small></h3><p>'+distribution+'</p>'+
      '<h3>同一岗位还提到</h3><div class="pairs">'+(together.map(([k,v])=>'<button>'+esc(k)+' <b>'+v+'</b></button>').join('')||'<small>暂无可比较的共现技能</small>')+'</div></div>';
    $('inspectJobs').onclick=()=>{skill=key;render()};
    [...el.querySelectorAll('.pairs button')].forEach((b,i)=>b.onclick=()=>{
      skill=together[i][0];field='all';$('mode').value='全部标签';render();
    });
  }
  function compare(base) {
    const full=base.filter(j=>j.sections);
    $('compare').hidden=!full.length;
    const scope=Object.entries(fields).slice(0,3);
    const columns=['方向 / 岗位数',...scope.map(([,label])=>label)];
    const actions=[];
    const table=counts(full.map(j=>j.cat)).map(([name,n])=>{
      const group=full.filter(j=>j.cat===name);
      const cells=scope.map(([section,label])=>{
        const top=counts(group.flatMap(j=>j.sections[section]).filter(k=>!nonTech.has(k))).slice(0,3);
        const tags=top.map(([tag,hits])=>{
          actions.push({name,section,tag});
          return '<button>'+esc(tag)+' <b>'+hits+'</b></button>';
        });
        return '<div><small>'+label+'</small>'+(tags.join('')||'—')+'</div>';
      });
      return '<div class="cross-row"><div><b>'+esc(name)+'</b> · '+n+'</div>'+cells.join('')+'</div>';
    });
    $('cross').innerHTML='<div class="cross-row cross-head">'+columns.map(x=>'<span>'+x+'</span>').join('')+'</div>'+table.join('');
    [...$('cross').querySelectorAll('button')].forEach((btn,i)=>btn.onclick=()=>{
      const a=actions[i];
      cat=a.name;field=a.section;skill=a.tag;more=false;$('mode').value='';
      render();$('insight').scrollIntoView();
    });
  }
  const switches=document.querySelectorAll('[data-kind]');
  function render() {
    page=1;
    for(const b of switches)b.setAttribute('aria-pressed',b.dataset.kind===kind);
    const q=$('query').value.trim().toLowerCase(),sector=$('sector').value;
    const alias={llm:'大模型',agent:'智能体',nlp:'自然语言处理',rl:'强化学习',cv:'视觉'}[q];
    const base=jobs.filter(j=>(!kind||j.kind===kind)&&sourceMatch[$('source').value](j)&&
      (!$('owner').value||j.own===$('owner').value)&&
      (!sector||(sector==='其他已知行业'?!['互联网','待核实'].includes(j.industry):sector===j.industry))&&
      (!$('edu').value||j.edu===$('edu').value)&&(!$('exp').value||j.exp===$('exp').value)&&
      (j.skills.includes(alias)||[j.title,j.company,j.loc,...j.skills].join(' ').toLowerCase().includes(q)));
    $('base').textContent=base.length+' 个岗位';
    bars('directions',counts(base.map(j=>j.cat)),base.length,cat,v=>{cat=v;skill=''});
    const subset=base.filter(j=>!cat||j.cat===cat);
    const complete=subset.filter(j=>j.sections);
    if(!complete.length)field='all';
    for(const b of lens) {
      b.disabled=b.dataset.field!=='all'&&!complete.length;
      b.setAttribute('aria-pressed',b.dataset.field===field);
    }
    const rows=field==='all'?subset:complete;
    const mode=$('mode').value;
    const inGroup=k=>mode ? mode==='全部标签'||groups[mode].includes(k) : !nonTech.has(k);
    const freq=counts(rows.flatMap(labels).filter(inGroup));
    // 查询恰好匹配一项技术时，先展示这项技术在所选岗位中的出现位置。
    const searched=freq.find(([k])=>k.toLowerCase()===q||k===alias);
    if(searched)freq.unshift(...freq.splice(freq.indexOf(searched),1));
    $('skillNote').textContent=(cat||'全部方向')+' · '+rows.length+' 份正文。按岗位去重，点击技能查看对应岗位。';
    bars('skills',more?freq:freq.slice(0,10),rows.length,skill,v=>skill=v);
    $('more').setAttribute('aria-expanded',more);
    $('more').hidden=freq.length<=10;
    $('more').textContent=more?'收起 ↑':'展开全部 '+freq.length+' 项 ↓';
    $('active').replaceChildren();
    for(const [v,clear] of [[cat,()=>{cat='';skill=''}],[skill,()=>skill='']]) {
      if(!v)continue;
      const b=document.createElement('button');
      b.textContent=v+' ×';b.onclick=()=>{clear();render()};$('active').append(b);
    }
    const order=$('order').selectedIndex,key=order===1?'company':'cat';
    filtered=rows.filter(j=>!skill||labels(j).includes(skill)).sort((a,b)=>order===2?
      (monthly(b)?.[0]||0)-(monthly(a)?.[0]||0):a[key].localeCompare(b[key],'zh'));
    matrix(filtered);profile(filtered);compare(base);inspector(skill||freq[0]?.[0],rows);show();
  }
  function show() {
    const size=12,n=Math.ceil(filtered.length/size);
    $('matches').textContent=filtered.length+' 个岗位 · '+new Set(filtered.map(j=>j.company)).size+' 家招聘单位';
    $('jobs').innerHTML='<div class="labels"><span>岗位 / 地点</span><span>公司 / 单位性质 · 行业</span><span>薪资 / 经验</span><span>方向 / 岗位类型</span><span>技能及出现位置</span></div>'+
      (filtered.slice((page-1)*size,page*size).map(j=>{
        const link=(url,label)=>'<a target="_blank" rel="noopener noreferrer" href="'+esc(url)+'">'+esc(label)+' ↗</a>';
        const tokens=arr=>arr.map(t=>t===skill?'<mark>'+esc(t)+'</mark>':esc(t)).join('、');
        const visible=[...new Set([skill,...labels(j),...j.skills].filter(Boolean))];
        const detail=j.sections?'<details><summary>'+tokens(visible.slice(0,3))+' · '+j.skills.length+' 项</summary>'+
          Object.entries(fields).filter(([k])=>j.sections[k].length).map(([k,name])=>'<p><b>'+name+'</b> '+tokens(j.sections[k])+'</p>').join('')+'</details>':tokens(j.skills)||'未提取到';
        return '<article class="job"><div>'+link(j.url,j.title)+'<small>'+esc(j.loc)+' · '+esc(j.state)+'</small></div>'+
          '<div>'+esc(j.company)+'<small>'+(j.ref?link(sources[j.ref-1],j.own):esc(j.own))+' · '+esc(j.industry)+'</small></div>'+
          '<div>'+esc(j.pay)+'<small>'+esc(j.exp)+' · '+esc(j.edu)+'</small></div>'+
          '<div>'+esc(j.cat)+'<small>'+kinds[j.kind]+'</small></div><div>'+detail+'</div></article>';
      }).join('')||'<p class="empty">没有匹配岗位，请调整筛选条件。</p>');
    $('pages').innerHTML=n>1?'<button id="prev">上一页</button>'+page+' / '+n+'<button id="next">下一页</button>':'';
    if(n>1)for(const [id,delta] of [['prev',-1],['next',1]]) {
      $(id).disabled=page+delta<1||page+delta>n;
      $(id).onclick=()=>{page+=delta;show();$('list').scrollIntoView()};
    }
  }
  $('method').onclick=()=>{$('notes').open=true;$('notes').scrollIntoView()};
  for(const b of switches)b.onclick=()=>{kind=b.dataset.kind;cat=skill='';more=false;render()};
  for(const id of ['source','owner','sector','exp','edu','query'])$(id).oninput=()=>{skill='';render()};
  for(const button of lens)button.onclick=()=>{field=button.dataset.field;skill='';more=false;render()};
  $('mode').onchange=()=>{skill='';more=false;render()};
  $('more').onclick=()=>{more=!more;render()};
  $('order').onchange=render;
  $('reset').onclick=()=>{
    document.querySelectorAll('select').forEach(s=>s.selectedIndex=0);
    $('query').value=cat=skill='';field='all';kind='算法';more=false;render();
  };
  render();
  if(location.hash==='#notes')$('method').click();
}
Promise.all(['data.json','guide.json'].map(async path=>{
  const r=await fetch(path);
  if(!r.ok)throw Error(r.status);
  return r.json();
})).then(([data,guide])=>init(data,guide)).catch(err=>{
  $('split').textContent='数据加载失败，请刷新页面。';console.error(err);
});
