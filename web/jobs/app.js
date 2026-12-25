'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const tools = new Set(['LangGraph','LangChain','MCP','Python','SQL','C++','Java','PyTorch','Spark','TensorFlow']);
const topics = new Set(['大模型','智能体','数据挖掘','深度学习','自动驾驶']);
function counts(list){
  const m = new Map();
  for(const name of list) m.set(name,(m.get(name)||0)+1);
  return [...m].sort((a,b)=>b[1]-a[1] || a[0].localeCompare(b[0],'zh'));
}
function options(id,label,values){
  $(id).add(new Option(label,''));
  for(const v of new Set(values)) $(id).add(new Option(v,v));
}
function init({jobs,total,summary,sources,date}){
  const core = jobs.filter(j=>j.kind==='算法');
  $('stamp').textContent=date+' 快照';
  $('total').textContent=total;
  $('split').textContent=core.length+' 个核心算法岗 · '+(jobs.length-core.length)+' 个应用岗';
  const cols=['合计','互联网','民企','国央企','科研院所','待核实'];
  $('matrix').innerHTML=['岗位范围',...cols].map(x=>'<small>'+x+'</small>').join('')+
    [['北京样本',total,...cols.slice(1).map(x=>summary[x])],
     ...[core,jobs].map((a,i)=>[i?'含应用研发':'核心算法',a.length,...cols.slice(1).map(x=>a.filter(j=>(x==='互联网'?j.industry:j.own)===x).length)])]
    .map(row=>row.map((v,i)=>i?'<b>'+v+'</b>':'<small>'+v+'</small>').join('')).join('');
  $('matrix').insertAdjacentHTML('afterend','<p class="coverage">'+summary.行业待核实+' 岗缺行业信息。末列指单位性质待核实。</p>');
  options('owner','单位性质',['民企','国央企','科研院所','待核实']);
  options('sector','全部行业',['互联网','其他已知行业','待核实']);
  options('edu','全部学历',jobs.map(j=>j.edu));
  options('exp','全部经验',jobs.map(j=>j.exp));
  let wide=false,cat='',skill='',more=false,page=1,filtered=[];
  function bars(id,entries,n,selected,choose){
    const el=$(id);
    el.innerHTML=entries.map(([k,v])=>'<button class="bar" aria-pressed="'+(selected===k)+'"><span>'+esc(k)+'</span><i><em style="width:'+v*100/n+'%"></em></i><b>'+v+'</b><small>'+(100*v/n).toFixed(1)+'%</small></button>').join('')||'<p class="empty">没有匹配记录，可调整筛选条件。</p>';
    [...el.children].forEach((b,i)=>{if(entries[i])b.onclick=()=>{choose(entries[i][0]===selected?'':entries[i][0]);render()}});
  }
  function render(){
    page=1;
    $('core').setAttribute('aria-pressed',!wide);
    $('wide').setAttribute('aria-pressed',wide);
    [...$('matrix').children].forEach((v,i)=>v.classList.toggle('focus',Math.floor(i/7)===(wide?3:2)));
    const q=$('query').value.trim().toLowerCase();
    const sector=$('sector').value;
    const base=(wide?jobs:core).filter(j=>
      (!$('owner').value||j.own===$('owner').value)&&
      (!sector||(sector==='其他已知行业'?!['互联网','待核实'].includes(j.industry):sector===j.industry))&&
      (!$('edu').value||j.edu===$('edu').value)&&(!$('exp').value||j.exp===$('exp').value)&&
      [j.title,j.company,j.loc].join(' ').toLowerCase().includes(q));
    $('base').textContent=base.length+' 个岗位';
    bars('directions',counts(base.map(j=>j.cat)),base.length,cat,v=>{cat=v;skill=''});
    const subset=base.filter(j=>!cat||j.cat===cat);
    const mode=$('mode').selectedIndex;
    const freq=counts(subset.flatMap(j=>j.skills).filter(k=>mode===2||(mode===1?tools.has(k):!tools.has(k)&&!topics.has(k))));
    $('skillNote').textContent=(cat||'全部方向')+' · '+subset.length+' 个岗位，同一技能每岗计一次。点击筛选明细。';
    bars('skills',more?freq:freq.slice(0,8),subset.length,skill,v=>skill=v);
    $('more').hidden=freq.length<=8;
    $('more').textContent=more?'收起 ↑':'展开全部 '+freq.length+' 项 ↓';
    $('active').replaceChildren();
    for(const [v,clear] of [[cat,()=>{cat='';skill=''}],[skill,()=>skill='']]){
      if(!v)continue;
      const b=document.createElement('button');
      b.textContent=v+' ×';b.onclick=()=>{clear();render()};$('active').append(b);
    }
    const key=$('order').selectedIndex?'company':'cat';
    filtered=subset.filter(j=>!skill||j.skills.includes(skill)).sort((a,b)=>a[key].localeCompare(b[key],'zh'));
    show();
  }
  function show(){
    const size=12,n=Math.ceil(filtered.length/size);
    $('matches').textContent=filtered.length+' 个岗位 · '+new Set(filtered.map(j=>j.company)).size+' 个公司展示名';
    $('jobs').innerHTML='<div class="labels"><span>岗位 / 地点</span><span>公司 / 单位性质 · 行业</span><span>薪资 / 经验</span><span>方向 / 岗位类型</span><span>技术标签</span></div>'+
      (filtered.slice((page-1)*size,page*size).map(j=>{
        const link=(url,label)=>'<a target="_blank" rel="noopener noreferrer" href="'+esc(url)+'">'+esc(label)+' ↗</a>';
        return '<article class="job"><div>'+link(j.url,j.title)+'<small>'+esc(j.loc)+'</small></div>'+
          '<div>'+esc(j.company)+'<small>'+(j.ref?link(sources[j.ref-1],j.own):esc(j.own))+' · '+esc(j.industry)+'</small></div>'+
          '<div>'+esc(j.pay)+'<small>'+esc(j.exp)+' · '+esc(j.edu)+'</small></div>'+
          '<div>'+esc(j.cat)+'<small>'+(j.kind==='应用'?'应用研发':'核心算法')+'</small></div><div>'+esc(j.skills.join('、')||'未提取到')+'</div></article>';
      }).join('')||'<p class="empty">没有匹配岗位，请移除筛选条件。</p>');
    $('pages').innerHTML=n>1?'<button id="prev">上一页</button>'+page+' / '+n+'<button id="next">下一页</button>':'';
    if(n>1)for(const [id,delta] of [['prev',-1],['next',1]]){
      $(id).disabled=page+delta<1||page+delta>n;
      $(id).onclick=()=>{page+=delta;show();$('list').scrollIntoView()};
    }
  }
  $('method').onclick=()=>{$('notes').open=true;$('notes').scrollIntoView()};
  for(const id of ['wide','core'])$(id).onclick=()=>{wide=id==='wide';skill='';render()};
  for(const id of ['owner','sector','exp','edu','query'])$(id).oninput=()=>{skill='';render()};
  $('mode').onchange=()=>{skill='';more=false;render()};
  $('more').onclick=()=>{more=!more;render()};
  $('order').onchange=render;
  $('reset').onclick=()=>{
    document.querySelectorAll('select').forEach(s=>s.selectedIndex=0);
    $('query').value=cat=skill='';more=wide=false;render();
  };
  render();
}
fetch('data.json').then(r=>{if(!r.ok)throw Error(r.status);return r.json()}).then(init).catch(err=>{
  $('split').textContent='数据加载失败，请刷新页面。';console.error(err);
});
