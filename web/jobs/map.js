'use strict';
const $ = id => document.getElementById(id);
const escapeText = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const offline = $('offline') && JSON.parse($('offline').textContent);

async function load(file) {
  const response = await fetch('../' + file + '.json');
  if (!response.ok) throw new Error(file);
  return response.json();
}

(offline ? Promise.resolve(offline.data) : Promise.all(['data','areas','beijing'].map(load)))
  .then(data => start(...data)).catch(error => {
    $('coverage').textContent = '地图数据载入失败，请刷新重试。';
    console.error(error);
  });

function start({jobs, checked}, anchors, {paths, stations}) {
  const keys = Object.keys;
  const unique = list => [...new Set(list)];
  const companies = list => unique(list.map(j => j.company));
  const types = list => unique(list.map(j => j.cat));
  const km = distance => distance.toFixed(1) + ' km';
  const distance = ([x,y],[u,v]) => Math.hypot(x-u,y-v) / 100;
  const midpoint = pay => {
    const m = pay.match(/^([\d.]+)-([\d.]+)K/);
    return m ? {low:+m[1],mid:(+m[1]+ +m[2])/2} : {low:0,mid:null};
  };
  const median = rows => {
    const nums = rows.map(j => j.mid).filter(v => v !== null).sort((a,b) => a-b);
    const n = nums.length;
    return {n, salary:n ? (nums[(n-1)>>1]+nums[n>>1])/2 : null};
  };
  const money = a => a.salary ? a.salary + 'K' : '—';
  const nameOf = loc => loc.slice(loc.indexOf('区')+1);
  const points = new Map();
  for (const [loc, anchor] of Object.entries(anchors)) {
    if (!anchor) continue;
    const station = typeof anchor === 'string';
    points.set(loc,{loc,name:nameOf(loc),pos:station ? stations[anchor] : anchor,
      ref:station ? anchor+'站附近' : nameOf(loc)+'一带'});
  }
  const active = jobs.filter(j => j.state === '完整 JD').map(j => ({
    ...j, ...midpoint(j.pay), area:points.get(j.loc),
    district:j.loc.slice(2,j.loc.indexOf('区')+1),
    text:[j.title,j.company,j.loc,j.cat,...j.skills].join(' ').toLowerCase()
  }));
  $('stamp').textContent = 'BOSS 直聘 · 核对至 ' + checked + ' · 不含实习岗';
  $('sample').textContent = '样本包含 ' + active.length + ' 个已读完整 JD 且核对时未见失效的北京岗位，默认展示核心算法岗。每个详情 ID 只计一次，无法推算全市在招总数或保证岗位仍然有效。';
  for (const d of unique(active.map(j => j.district)).filter(Boolean).sort((a,b)=>a.localeCompare(b,'zh')))
    $('district').add(new Option(d,d));
  function updateDirections() {
    const select = $('direction'), previous = select.value;
    select.length = 1;
    const values = types(active.filter(j => !$('kind').value || j.kind === $('kind').value));
    for (const v of values) select.add(new Option(v,v));
    if (values.includes(previous)) select.value = previous;
  }

  // Coordinates are local map units of 10 m. No origin is sent to a server.
  const storageKey = 'know.jobs.origin.v1';
  let origin = offline?.origin ?? null;
  if (!offline) {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      if (saved && typeof saved.name === 'string' && saved.pos?.length === 2 && saved.pos.every(Number.isFinite)) {
        origin = saved;
        $('remember').checked = true;
      }
    } catch {}
  }
  let areas = [], missing = [], selected = null, picking = false, heat = false, metro = false;
  const stationOptions = new Map(Object.entries(stations));
  for (const p of points.values()) if (!stationOptions.has(p.name)) stationOptions.set(p.name,p.pos);
  for (const name of stationOptions.keys()) $('stations').append(new Option(name,name));
  $('saveLabel').hidden = !!offline;
  $('restore').hidden = !offline;
  $('originButton').onclick = () => {
    $('station').value = '';
    $('station').setCustomValidity('');
    $('forget').hidden = !origin;
    $('originDialog').showModal();
    $('station').focus();
  };
  $('close').onclick = () => $('originDialog').close();
  $('forget').onclick = () => setOrigin(null);
  $('restore').onclick = () => setOrigin(offline.origin);
  $('station').oninput = () => $('station').setCustomValidity('');
  $('choose').onsubmit = e => {
    e.preventDefault();
    let name = $('station').value.trim();
    if (!stationOptions.has(name)) name = name.replace(/站$/,'');
    if (!stationOptions.has(name)) {
      $('station').setCustomValidity('请从列表选择，或改用地图选点。');
      return $('station').reportValidity();
    }
    setOrigin({name,pos:stationOptions.get(name)});
  };
  function pickMode(value) {
    picking = value;
    $('picking').hidden = !value;
    $('canvas').style.cursor = value ? 'crosshair' : 'grab';
    $('tip').hidden = true;
    draw();
  }
  $('pick').onclick = () => {
    $('originDialog').close();
    pickMode(true);
    $('canvas').scrollIntoView({block:'nearest'});
  };
  $('picking').onclick = () => pickMode(false);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') pickMode(false); });
  function setOrigin(value) {
    $('originDialog').close();
    pickMode(false);
    origin = value;
    let saved = true;
    if (!offline) {
      if (!value) $('remember').checked = false;
      try {
        if ($('remember').checked) localStorage.setItem(storageKey, JSON.stringify(origin));
        else localStorage.removeItem(storageKey);
      } catch { saved = false; }
    }
    updateOrigin();
    apply();
    if (!saved) $('hint').textContent = '浏览器存储不可用，本次更改只在当前页面生效。';
  }
  function updateOrigin() {
    $('originButton').querySelector('span').textContent = origin ? '起点 · '+origin.name : '设置通勤起点';
    $('radius').hidden = $('sort').options[1].disabled = !origin;
    if (!origin) $('radius').value = '0';
    $('sort').value = origin ? 'distance' : 'count';
    $('hint').textContent = origin ? '直线距离估算到商圈，办公地址以公司确认为准。' : '设置起点后可按直线距离筛选，位置仅在本机使用。';
  }
  function apply() {
    pickMode(false);
    const query = $('search').value.trim().toLowerCase().split(/\s+/);
    const match = active.filter(j =>
      (!$('kind').value || j.kind === $('kind').value) &&
      (!$('direction').value || j.cat === $('direction').value) &&
      (!$('district').value || j.district === $('district').value) &&
      j.low >= +$('minimum').value && query.every(s => j.text.includes(s)));
    const groups = new Map(), range = +$('radius').value;
    missing = [];
    for (const j of match) {
      if (!j.area) { missing.push(j); continue; }
      const dist = origin ? distance(j.area.pos,origin.pos) : null;
      if (range && dist > range) continue;
      if (!groups.has(j.loc)) groups.set(j.loc,{...j.area,dist,list:[]});
      groups.get(j.loc).list.push(j);
    }
    areas = Array.from(groups.values(), a => ({...a,...median(a.list),count:a.list.length}));
    areas.sort((a,b)=>b.count-a.count);
    const mapped = areas.flatMap(a=>a.list), total = median(mapped);
    $('metrics').innerHTML = [[mapped.length,'可定位岗位'],[areas.length,'商圈'],[companies(mapped).length,'家公司'],
      [money(total),'月薪中位数 · '+total.n+' 岗']].map(([v,k])=>'<div><strong>'+v+'</strong><small>'+k+'</small></div>').join('');
    $('unknown').hidden = !missing.length;
    $('unknown').textContent = '未定位 '+missing.length+' 岗 ↗';
    const out = match.length-missing.length-mapped.length;
    $('coverage').textContent = '符合岗位条件 '+match.length+' 个 · 地图收录 '+mapped.length+' 个'+
      (range ? ' · 超出范围 '+out+' 个' : '')+' · 未定位 '+missing.length+' 个';
    showRanking();
    fit();
  }
  $('filters').onsubmit = e => e.preventDefault();
  $('clearFilters').onclick = () => {
    $('filters').reset();
    $('radius').value = '0';
    updateDirections();
    updateOrigin();
    apply();
  };
  for (const id of ['kind','district','direction','minimum','radius']) $(id).onchange = () => {
    if (id === 'kind') updateDirections();
    apply();
  };
  $('search').oninput = apply;

  // All areas, including dots merged at the current zoom, have a keyboard-accessible row.
  function showRanking() {
    selected = null;
    $('listTitle').textContent = '商圈排行';
    $('sort').hidden = false;
    $('back').hidden = true;
    $('listAll').hidden = !areas.length;
    const sort = $('sort').value;
    const order = [...areas].sort((a,b) =>
      (sort === 'salary' ? b.salary-a.salary : sort === 'distance' ? a.dist-b.dist : 0) || b.count-a.count);
    $('subhead').textContent = areas.length + ' 个商圈 · '+(origin ? '距离 / ' : '')+'岗位数 / 月薪中位数';
    const rows = $('rows');
    rows.replaceChildren();
    if (!areas.length) rows.innerHTML = '<p class="empty">没有可定位的岗位。请调整筛选条件或查看未定位岗位。</p>';
    for (const a of order) {
      const button = document.createElement('button');
      button.className = 'area';
      const detail = [a.loc.slice(2,a.loc.indexOf('区')+1), origin ? km(a.dist) : ''].filter(Boolean).join(' · ');
      button.innerHTML = '<span><b>'+escapeText(a.name)+'</b>'+detail+'</span><em>'+a.count+' 岗</em>'+
        '<small>'+escapeText(companies(a.list).slice(0,3).join('、'))+'</small><small>'+money(a)+'</small>'+
        '<i style="--size:'+a.count/areas[0].count*100+'%"></i>';
      button.onclick = () => openArea(a);
      rows.append(button);
    }
    rows.scrollTop = 0;
    draw();
  }
  function openArea(a, all=false) {
    selected = a;
    const list = all ? areas.flatMap(p=>p.list) : a ? a.list : missing;
    $('sort').hidden = true;
    $('listAll').hidden = true;
    $('back').hidden = false;
    $('listTitle').textContent = all ? '地图岗位' : a ? a.loc.slice(2) : '未定位岗位';
    const byDistance = all && $('sort').value === 'distance';
    if (all) {
      $('subhead').textContent = list.length+' 岗 · '+companies(list).length+' 家公司 · '+(byDistance ? '按直线距离从近到远' : '按月薪中点从高到低');
    } else if (a) {
      $('subhead').textContent = [a.ref,origin ? '约 '+km(a.dist) : '',a.count+' 岗',companies(list).length+' 家公司',
        a.n ? '月薪中位数 '+money(a)+'（'+a.n+' 岗）' : '无月薪样本'].filter(Boolean).join(' · ');
      const counts = types(list).map(t => [t,list.filter(j=>j.cat===t).length]).sort((a,b)=>b[1]-a[1]);
      const breakdown = document.createElement('div');
      breakdown.textContent = counts.slice(0,3).map(([t,n])=>t+' '+n+' 岗').join(' · ')+(counts.length>3?' 等':'');
      $('subhead').append(breakdown);
      if (origin) focus([origin.pos,a.pos]);
      else focus([a.pos],Math.max(scale,0.48));
    } else {
      const city = list.filter(j=>j.loc==='北京').length;
      $('subhead').textContent = '仅标北京 '+city+' 岗 · 地点待核实 '+(list.length-city)+' 岗 · 不参与距离筛选';
      draw();
    }
    const rows = $('rows');
    const rank = j => byDistance ? distance(j.area.pos,origin.pos) : 0;
    rows.innerHTML = [...list].sort((a,b)=>rank(a)-rank(b) || b.mid-a.mid).map(j=>
      '<article class="posting"><a target="_blank" rel="noopener noreferrer" href="'+j.url+'">'+escapeText(j.title)+' ↗</a>'+
      '<p>'+escapeText(j.company)+'<span>'+escapeText(j.pay)+'</span></p>'+
      '<small>'+[!a ? j.loc : '',all && origin ? km(distance(j.area.pos,origin.pos)) : '',j.cat,j.exp,j.edu].filter(Boolean).map(escapeText).join(' · ')+'</small>'+
      (j.skills.length ? '<details><summary>技能提及 · '+j.skills.length+' 项</summary><p>'+escapeText(j.skills.join('、'))+'</p></details>' : '')+'</article>'
    ).join('');
    rows.scrollTop = 0;
    if (innerWidth<=760) $('results').scrollIntoView({block:'nearest'});
  }
  $('back').onclick = () => { showRanking(); fit(); };
  $('sort').onchange = showRanking;
  $('listAll').onclick = () => openArea(null,true);
  $('unknown').onclick = () => openArea(null);

  const canvas = $('canvas'), ctx = canvas.getContext('2d');
  const layers = Object.fromEntries(keys(paths).map(k=>[k,new Path2D(paths[k])]));
  let w=0, h=0, scale=0.12, cx=0, cy=0, dots=[], frame;
  const clamp = (n,min,max) => Math.max(min,Math.min(n,max));
  const project = ([x,y]) => [(x-cx)*scale+w/2,(y-cy)*scale+h/2];
  const unproject = ([x,y]) => [(x-w/2)/scale+cx,(y-h/2)/scale+cy];
  function focus(positions, zoom) {
    const xs=positions.map(p=>p[0]), ys=positions.map(p=>p[1]);
    const x=Math.min(...xs), y=Math.min(...ys), dx=Math.max(...xs)-x, dy=Math.max(...ys)-y;
    scale=clamp(zoom || Math.min((w-104)/dx,(h-135)/dy,0.46),0.035,2.3);
    cx=x+dx/2;
    cy=y+dy/2-10/scale;
    draw();
  }
  function fit(all=false) {
    let pos=areas.map(a=>a.pos);
    // In a broad citywide search, frame the middle 94% of jobs along each axis.
    if (!all && areas.length>=30 && !$('district').value && !+$('radius').value) {
      const jobs=areas.flatMap(a=>a.list);
      const bounds=[0,1].map(axis=>{
        const values=jobs.map(j=>j.area.pos[axis]).sort((a,b)=>a-b);
        const skip=Math.floor(values.length*.03);
        return [values[skip],values[values.length-1-skip]];
      });
      pos=bounds[0].map((x,i)=>[x,bounds[1][i]]);
    }
    if (origin) pos.push(origin.pos);
    if (pos.length) focus(pos);
    else focus([[0,0]],0.14);
  }
  function zoomAt(factor, pos=[w/2,h/2]) {
    const p=unproject(pos);
    scale=clamp(scale*factor,0.035,2.3);
    const q=unproject(pos);
    cx+=p[0]-q[0]; cy+=p[1]-q[1];
    draw();
  }
  function setHeat(value) {
    heat=value;
    $('dots').setAttribute('aria-pressed',!heat);
    $('heat').setAttribute('aria-pressed',heat);
    $('legend').innerHTML=heat ? '少 <i class="gradient"></i> 多' : '<i></i> 商圈岗位数';
    draw();
  }
  $('dots').onclick=()=>setHeat(false);
  $('heat').onclick=()=>setHeat(true);
  $('subway').onclick=()=>{
    metro=!metro;
    $('subway').setAttribute('aria-pressed',metro);
    draw();
  };
  $('plus').onclick=()=>zoomAt(1.6);
  $('minus').onclick=()=>zoomAt(1/1.6);
  $('fit').onclick=$('outside').onclick=()=>fit(true);
  function draw() {
    $('tip').hidden=true;
    cancelAnimationFrame(frame);
    frame=requestAnimationFrame(paint);
  }
  function circle(x,y,r,fill,line,width=1) {
    ctx.beginPath(); ctx.arc(x,y,r,0,2*Math.PI);
    if (fill) {ctx.fillStyle=fill;ctx.fill();}
    if (line) {ctx.lineWidth=width;ctx.strokeStyle=line;ctx.stroke();}
  }
  function label(str,x,y,size,color,weight=600,halo='#ffffffed') {
    ctx.font=weight+' '+size+'px system-ui,"PingFang SC",sans-serif';
    if (halo) {ctx.strokeStyle=halo;ctx.lineWidth=3;ctx.strokeText(str,x,y);}
    ctx.fillStyle=color;
    ctx.fillText(str,x,y);
  }
  function background() {
    ctx.fillStyle='#ebeff3'; ctx.fillRect(0,0,w,h);
    ctx.save();
    ctx.translate(w/2-cx*scale,h/2-cy*scale);
    ctx.scale(scale,scale);
    const stroke=(layer,color,width)=>{
      ctx.strokeStyle=color;ctx.lineWidth=width/scale;ctx.stroke(layers[layer]);
    };
    ctx.fillStyle='#d1e7d7';ctx.fill(layers.park);
    ctx.fillStyle='#aed6eb';ctx.fill(layers.lake);
    stroke('river','#add5ed',Math.min(5,1.3+scale*2));
    stroke('road','#ffffff',Math.min(5,0.9+scale*2));
    stroke('ring','#d3d9e0',Math.min(10,2.7+scale*5));
    stroke('ring','#fffdf8',Math.min(9,1.8+scale*5));
    if (metro) stroke('rail','#479989',1.65);
    ctx.restore();
    if (origin) {
      const [x,y]=project(origin.pos);
      const range=+$('radius').value;
      if (range) {
        ctx.setLineDash([5,5]);
        circle(x,y,range*scale*100,'#e7832509','#cc6429',1.4);
        ctx.setLineDash([]);
      }
      if (selected) {
        ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(...project(selected.pos));
        ctx.strokeStyle='#d66524';ctx.lineWidth=1.8;ctx.setLineDash([5,4]);ctx.stroke();ctx.setLineDash([]);
      }
    }
  }
  // Merge overlapping circles on screen only. Counts and distance filters always use original points.
  function cluster() {
    dots=[];
    const size=n=>Math.min(25,9+Math.sqrt(n)*2.1);
    let outside=0;
    const ordered=selected?[selected,...areas.filter(a=>a!==selected)]:areas;
    for (const a of ordered) {
      const [x,y]=project(a.pos);
      if (x<0 || x>w || y<0 || y>h) { outside+=a.count; continue; }
      const r=size(a.count);
      const d=dots.find(p=>p.areas[0]!==selected && Math.hypot(p.x-x,p.y-y)<p.r+r+4);
      if (d) {
        d.areas.push(a);
        d.count+=a.count;
        d.r=size(d.count);
      } else dots.push({x,y,r,count:a.count,areas:[a]});
    }
    $('outside').hidden=!outside || picking;
    $('outside').textContent=outside+' 岗在视野外 · 全览';
    dots.sort((a,b)=>Number(b.areas.includes(selected))-Number(a.areas.includes(selected)) || b.count-a.count);
  }
  const raster=document.createElement('canvas');
  const g=raster.getContext('2d',{willReadFrequently:true});
  const ramp=['#70acf6','#57d7cd','#feda59','#fe643d','#bb2538'];
  raster.width=256; raster.height=1;
  const gradient=g.createLinearGradient(0,0,255,0);
  ramp.forEach((color,i)=>gradient.addColorStop(i/(ramp.length-1),color));
  g.fillStyle=gradient;g.fillRect(0,0,256,1);
  const palette=g.getImageData(0,0,256,1).data;
  function density() {
    raster.width=Math.ceil(w/2);raster.height=Math.ceil(h/2);
    const r=clamp(130*scale,18,56);
    for (const a of areas) {
      const [x,y]=project(a.pos).map(v=>v/2);
      const radial=g.createRadialGradient(x,y,0,x,y,r);
      radial.addColorStop(0,'rgba(0,0,0,'+Math.min(.95,Math.sqrt(a.count/areas[0].count))+')');
      radial.addColorStop(1,'transparent');
      g.fillStyle=radial;
      g.fillRect(x-r,y-r,2*r,2*r);
    }
    const img=g.getImageData(0,0,raster.width,raster.height);
    for(let i=0;i<img.data.length;i+=4) {
      const value=img.data[i+3];
      img.data[i]=palette[value*4];img.data[i+1]=palette[value*4+1];img.data[i+2]=palette[value*4+2];
      img.data[i+3]=Math.min(206,value*2.5);
    }
    g.putImageData(img,0,0);ctx.drawImage(raster,0,0,w,h);
  }
  const districts = [
    ['海淀区',-1380,-770],['朝阳区',1100,-480],['丰台区',-1050,670],['石景山区',-1700,130],
    ['东城区',65,-55],['西城区',-350,18],['大兴区',-260,1710],['通州区',2240,410],
    ['昌平区',-930,-2200],['顺义区',1920,-2360],['房山区',-2070,1760]
  ];
  function paint() {
    if (!w || !h) return;
    ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';
    background();
    cluster();
    if (heat) density();
    const taken=[[0,0,228,57],[w-55,0,w,135],[0,h-44,135,h],[w-147,h-27,w,h]];
    if (!$('outside').hidden) taken.push(w<480?[0,h-72,140,h]:[135,h-48,302,h]);
    const free=(x,y,b,height=18)=>{
      const l=x-b/2,t=y-height/2,r=l+b,f=t+height;
      if (l<2 || t<2 || r>w-2 || f>h-2 || taken.some(([a,b,c,d])=>l<c && a<r && t<d && b<f)) return false;
      taken.push([l,t,r,f]);
      return true;
    };
    const reserve=(x,y,r)=>taken.push([x-r,y-r,x+r,y+r]);
    const pin=origin && project(origin.pos);
    if (pin) reserve(...pin,14);
    for (const d of dots) reserve(d.x,d.y,heat?5:d.r+2);
    if (metro) for (const p of Object.values(stations)) {
      const [x,y]=project(p);
      if (scale>.23) circle(x,y,2.4,'white','#318677',1.2);
    }
    for (const d of [...dots].reverse()) {
      const {x,y,r,count}=d, active=d.areas.includes(selected);
      if (heat) circle(x,y,active?6:3.5,'#112c55','white',1.5);
      else {
        circle(x,y+2,r+2,'#123d731c');
        circle(x,y,r,active?'#0e2349':count>=10?'#194fce':count>=3?'#336fe0':'#5685d9','#fff',2);
        if (active) circle(x,y,r+3,null,'#163e8a',1.6);
        label(count,x,y,count>=10?14:12,'#fff',700,null);
      }
    }
    function nearby(text,x,y,r,color,size) {
      const b=text.length*size+6;
      for (const [u,v] of [[0,-r-11],[0,r+11],[b/2+r+1,0],[-b/2-r-1,0]]) {
        if (free(x+u,y+v,b)) { label(text,x+u,y+v,size,color); break; }
      }
    }
    if (pin) {
      const [x,y]=pin;
      const same=dots.find(d=>Math.hypot(d.x-x,d.y-y)<d.r+5);
      if (same) circle(same.x,same.y,same.r+3,null,'#e65d18',3);
      else {
        circle(x,y,14,'#e1642433');
        circle(x,y,8,'#e65d18','white',2.5);
      }
      nearby('起点',x,y,same?Math.max(same.r+3,15):15,'#ae430d',13);
    }
    for (const d of dots) {
      const name=d.areas[0].name+(d.areas.length>1?'等':'');
      nearby(name,d.x,d.y,heat?5:d.r,'#183964',d.count>=8?13:12);
    }
    for (const [name,x,y] of districts) {
      const [u,v]=project([x,y]);
      if (free(u,v,name.length*15+4,21)) label(name,u,v,14,'#75869a',500,'#f5f8fae8');
    }
    if (metro && scale>.3) for (const [name,p] of Object.entries(stations)) {
      const [x,y]=project(p);
      if (free(x,y-10,name.length*11+5,16)) label(name,x,y-10,11,'#1e7066',500);
    }
    const unit=[10,5,2,1,.5,.2,.1].find(k=>k*100*scale<80);
    const length=unit*100*scale;
    const right=w-15,bottom=h-25;
    ctx.beginPath();ctx.moveTo(right-length,bottom-4);ctx.lineTo(right-length,bottom);
    ctx.lineTo(right,bottom);ctx.lineTo(right,bottom-4);ctx.strokeStyle='#52647c';ctx.lineWidth=1.5;ctx.stroke();
    label(unit+' km',right-length/2,bottom-10,10,'#314864',500);
    if (!areas.length) label('暂无匹配商圈',w/2,h/2-38,16,'#56677f');
  }
  const eventPoint=e=>{
    const rect=canvas.getBoundingClientRect();
    return [e.clientX-rect.left,e.clientY-rect.top];
  };
  function hit([x,y]) { return dots.find(d=>Math.hypot(x-d.x,y-d.y)<d.r+4); }
  function tap(pos) {
    if (picking) return setOrigin({name:'地图选点',pos:unproject(pos).map(Math.round)});
    const d=hit(pos);
    if (!d) return;
    if (d.areas.length===1) return openArea(d.areas[0]);
    focus(d.areas.map(a=>a.pos),Math.min(2.3,scale*2.6));
  }
  function hover(pos) {
    const d=hit(pos), tip=$('tip');
    canvas.style.cursor=picking?'crosshair':d?'pointer':'grab';
    if (picking || !d) { tip.hidden=true; return; }
    const a=d.areas[0];
    tip.innerHTML='<b>'+escapeText(d.areas.map(p=>p.name).join('、'))+'</b><small>'+d.count+' 岗 · '+
      (d.areas.length>1 ? '点击放大查看' : companies(a.list).length+' 家'+(origin?' · '+km(a.dist):''))+'</small>';
    tip.hidden=false;
    tip.style.left=clamp(d.x+15,5,w-tip.offsetWidth-5)+'px';
    tip.style.top=Math.max(5,d.y-tip.offsetHeight-16)+'px';
  }
  const pointers=new Map();
  let down;
  canvas.onpointerdown=e=>{
    if (e.button!==0) return;
    canvas.setPointerCapture(e.pointerId);
    const p=eventPoint(e);
    pointers.set(e.pointerId,p);
    down=pointers.size===1?p:null;
    canvas.style.cursor='grabbing';
  };
  canvas.onpointermove=e=>{
    const p=eventPoint(e), last=pointers.get(e.pointerId);
    if (!last) return hover(p);
    if (down && Math.hypot(down[0]-p[0],down[1]-p[1])>5) down=null;
    const second=[...pointers.values()].find(q=>q!==last);
    pointers.set(e.pointerId,p);
    if (second) {
      const before=distance(last,second);
      if (before) zoomAt(distance(p,second)/before,second);
    } else {
      cx-=(p[0]-last[0])/scale; cy-=(p[1]-last[1])/scale;
      draw();
    }
  };
  canvas.onpointerup=e=>{
    pointers.delete(e.pointerId);
    if (down) tap(eventPoint(e));
    down=null;
    canvas.style.cursor=picking?'crosshair':'grab';
  };
  canvas.onpointercancel=e=>{pointers.delete(e.pointerId);down=null;};
  canvas.onpointerleave=()=>{ $('tip').hidden=true; };
  canvas.addEventListener('wheel',e=>{
    if (document.activeElement!==canvas && !e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    zoomAt(Math.exp(-clamp(e.deltaY,-110,110)*.004),eventPoint(e));
  },{passive:false});
  canvas.onkeydown=e=>{
    if (e.key==='+' || e.key==='=') zoomAt(1.6);
    else if (e.key==='-') zoomAt(1/1.6);
    else if (e.key==='ArrowLeft') cx-=50/scale;
    else if (e.key==='ArrowRight') cx+=50/scale;
    else if (e.key==='ArrowUp') cy-=50/scale;
    else if (e.key==='ArrowDown') cy+=50/scale;
    else return;
    e.preventDefault();
    draw();
  };
  new ResizeObserver(()=>{
    w=canvas.clientWidth;h=canvas.clientHeight;
    const ratio=Math.min(2,devicePixelRatio || 1);
    canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
    if (selected) focus([selected.pos],scale);
    else fit();
  }).observe(canvas);
  updateDirections();
  updateOrigin();
  setHeat(false);
  apply();
}
