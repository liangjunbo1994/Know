'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const pct = (a,b) => b ? (100*a/b).toFixed(1)+'%' : '—';
const fields = {work:'岗位职责', need:'任职要求', plus:'优先项', other:'其他提及'};
const guidance = {
  大模型:'主方向按主要职责划分。这里的“大模型”按正文提及计数，也覆盖智能体、数据挖掘和检索等方向。',
  记忆机制:'区分对话状态、长期偏好与任务经验，关注写入时机、检索准确性、更新和过期机制。',
  任务规划:'把目标分解成带依赖关系的步骤。常见评测关注长链成功率、失败后的重规划和工具成本。',
  算子优化:'先定位算力或显存带宽瓶颈，再检查算子融合、访存与并行方式，比较吞吐、延迟和精度。',
  分布式训练:'关注模型、数据和优化器状态如何切分，计算与通信如何重叠，以及故障时如何恢复。',
  CUDA:'关注线程组织、显存访问、同步和算子性能分析，结合推理框架识别实际的优化对象。',
  VLA:'把视觉、语言指令和机器人动作关联起来。留意动作表示、轨迹数据、仿真验证和真机成功率。',
  排序:'区分粗排、精排、重排，结合目标函数、样本偏差和在线实验判断优化空间。',
  召回:'从大规模候选集中选出相关项目，通常需要平衡召回率、覆盖度、延迟和计算成本。',
  知识图谱:'从实体与关系抽取开始，经消歧、融合、入图、图查询与验证，支撑多跳检索和推理。',
  Spark:'常用于大规模样本构建、离线特征计算和数据分析，重点是分区、数据倾斜和作业成本。上游数据口径会直接影响训练样本。',
  Python:'常用于数据处理、模型实验和评测脚本。看同岗框架可以区分训练、数据分析和应用开发。',
  PyTorch:'关注用张量实现模型、组织训练循环、调试损失与性能。在分布式岗位中还会涉及显存管理和训练并行。',
  TensorFlow:'部分岗位会把 TensorFlow 和 PyTorch 并列为可选框架，可在原 JD 中确认是否要求同时掌握。',
  数据处理:'确认工作重点在训练语料、评测样本还是业务特征。常见环节包括清洗、去重、质量检查和样本分布分析。',
  数据构建:'将原始样本整理为可用于训练或评测的数据集，关注标注规范、质量检查、样本配比和数据泄漏。',
  检索与搜索:'从查询理解、候选召回到重排序，常用召回率和排序指标分别定位问题。',
  偏好对齐:'把用户或标注者的偏好转化为训练信号，常用偏好样本对、奖励模型或策略优化。',
  预训练:'关注语料配比、分词、训练稳定性、分布式并行以及下游评测。与已有基座上继续训练的成本差异很大。',
  后训练:'在基座模型上强化指令遵循、复杂推理等能力，常用示范数据、偏好数据与可验证奖励。',
  提示词:'把任务、约束、样例和输出格式写成可复用模板，通过评测集和失败样本验证修改是否有效。',
  工作流:'把任务分成可执行步骤，明确输入、输出、分支条件、重试和人工确认点。',
  向量数据库:'存储向量和元数据，按相似度召回候选。关注索引、过滤条件、更新速度以及召回率和延迟的取舍。',
  多智能体:'在多个智能体之间分配子任务，并管理共享状态、结果校验、失败恢复和额外调用成本。',
  'C++':'留意是否同时要求模型部署、CUDA 或实时推理。这类组合通常涉及计算性能与延迟。',
  微调:'从样本构造、训练方法选择到效果评测。SFT 描述用什么监督信号训练，LoRA 描述更新哪些参数，两者可以组合。',
  SFT:'用示范数据训练模型按预期输出，常见工作包括构建指令或轨迹数据、清洗、训练和评测。',
  LoRA:'冻结基座权重，训练低秩增量。重点是选择注入层、秩和学习率，并验证效果与显存开销。',
  强化学习:'关注如何设计奖励、采样和更新策略。语言模型偏好对齐与自动驾驶决策的任务和评估指标不同。',
  DPO:'以成对的偏好样本直接优化模型，关键是偏好数据质量、参考模型和偏好强度。',
  GRPO:'比较同一问题的多条采样结果来估计相对优势，重点关注奖励设计和组内样本差异。',
  Transformer:'留意注意力机制、位置编码和推理缓存。模型架构研究与部署加速关注的细节不同。',
  '评测与评估':'通常涉及构建评测集、定义业务指标、分析失败样本，并在模型或流程变化后做回归验证。',
  RAG:'从文档切分、向量化、召回、重排到带依据的生成，需分别定位检索遗漏和生成错误。',
  智能体:'常见任务是把目标拆成步骤，调用工具并维护上下文，再评估执行成功率和异常恢复能力。',
  工具调用:'把外部工具描述成模型可选的操作，校验参数并处理失败、重试和返回结果。',
  MCP:'统一应用连接工具和数据源的方式，关注工具发现、参数定义、调用权限和结果处理。',
  LangGraph:'把智能体执行过程表示为有状态的图，适合分支、循环、人工确认和中断恢复。',
  多模态:'同时建模图像、文本、语音等输入。结合 VLM、VLA 或图文检索等词可以区分任务。',
  部署:'让模型以服务或端侧组件运行，常见约束包括推理延迟、吞吐量、内存和稳定性。',
  特征工程:'从原始数据中提取可建模的信号，重点关注时间穿越、线上线下一致性和特征增益。',
  SQL:'用于样本提取、指标统计和异常排查。窗口函数、连接去重与时间边界直接影响训练数据质量。'
};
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
function init({jobs,total,summary,sources,date,checked,full,groups,search}) {
  const current=jobs.filter(sourceMatch.full), topics=new Set(groups['方向词']);
  const byKind=kind=>current.filter(j=>j.kind===kind);
  const history=jobs.length-current.length;
  $('stamp').textContent='BOSS 直聘 · '+date+' 至 '+checked;
  $('total').textContent=byKind('算法').length;
  $('split').textContent='共 '+current.length+' 个岗位可分析，含应用和系统岗';
  $('progress').textContent=full+' / '+total+' 份正文 · '+pct(full,total);
  $('fill').style.width=pct(full,total);
  $('audit').textContent='待补 '+(total-full)+' 份　复核剔除 '+search.excluded+' 岗　入选后失效 '+history+' 岗';
  const terms=Object.entries(search.terms);
  const searchTitle=terms.length+' 组 · '+terms.flatMap(([,v])=>v).length+' 个检索词与筛选过程';
  $('showSearch').textContent=searchTitle+' ↓';
  $('showSearch').onclick=()=>{
    const hide=$('searchInfo').hidden=!$('searchInfo').hidden;
    $('showSearch').setAttribute('aria-expanded',!hide);
    $('showSearch').textContent=hide?searchTitle+' ↓':'收起检索词 ↑';
  };
  $('scopeNote').textContent=search.pages+' 个列表页共 '+search.cards+' 条记录，按详情 ID 去重后剩 '+search.unique+' 条。其中 '+search.beijing+' 条标记北京，再合并早期独有的 '+search.previous+' 条，共 '+total+' 条。取得 '+full+' 份正文，排除 '+search.excluded+' 份非目标记录，再扣除 '+history+' 份已关闭或过期的入选记录，剩 '+current.length+' 份。';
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
    const rows=[['范围','合计',...columns],['北京列表',total,...columns.map(k=>summary[k])],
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
    const together=counts(complete.flatMap(j=>j.skills).filter(k=>k!==key&&!topics.has(k))).slice(0,5);
    const distribution=Object.entries(fields).filter(([id])=>id!=='other'||complete.some(j=>j.sections.other.includes(key))).map(([id,name])=>name+' <b>'+complete.filter(j=>j.sections[id].includes(key)).length+'</b>').join('　');
    const group=Object.keys(groups).find(k=>groups[k].includes(key))||'技术标签';
    el.innerHTML='<div><small>'+esc(group)+' · '+found.length+' 岗提及</small><h2>'+esc(key)+'</h2>'+
      (guidance[key]?'<p>'+esc(guidance[key])+'</p>':'')+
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
        const top=counts(group.flatMap(j=>j.sections[section]).filter(k=>!topics.has(k))).slice(0,3);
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
    const inGroup=k=>mode ? mode==='全部标签'||groups[mode].includes(k) : !topics.has(k);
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
}
fetch('data.json').then(r=>{if(!r.ok)throw Error(r.status);return r.json()}).then(init).catch(err=>{
  $('split').textContent='数据加载失败，请刷新页面。';console.error(err);
});
