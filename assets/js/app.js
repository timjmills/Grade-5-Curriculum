(function(){
  var me=document.currentScript.src;
  function load(name, then){
    var s=document.createElement('script'); s.src=me.replace('app.js',name);
    s.onload=then; s.onerror=then; document.head.appendChild(s);
  }
  load('data.js', function(){ load('units.js', init); });

  var SUBJ_COLORS={Reading:'#3c8d40',Grammar:'#3f6bb5',Writing:'#5b8fd6',Math:'#c96b1e',Explorer:'#22808f',Spelling:'#b08900',Vocabulary:'#b05580'};
  var UNITS={1:'The Amazing Body',2:'Changes in Matter',3:'Global Goods',4:'Our Past and Present',5:'Existing, Endangered, Extinct',6:'Earth, Space & Beyond',7:'Forces, Energy & Disasters'};
  var DAYS=['Sun','Mon','Tue','Wed','Thu'];
  function store(){ try{return JSON.parse(localStorage.getItem('g5-done')||'{}')}catch(e){return {}} }
  function save(s){ localStorage.setItem('g5-done', JSON.stringify(s)); }
  function offset(){ try{return JSON.parse(localStorage.getItem('g5-subj-off')||'[]')}catch(e){return []} }
  function saveOff(a){ localStorage.setItem('g5-subj-off', JSON.stringify(a)); }
  function pad(n){ return String(n).padStart(2,'0'); }

  function init(){
    // Drive buttons
    var links=window.DRIVE_LINKS||{};
    document.querySelectorAll('.drive-btn').forEach(function(b){
      var url=links[b.dataset.driveKey]; if(url){ b.href=url; b.hidden=false; }
    });
    // Current week banner (home)
    var cw=document.getElementById('current-week');
    if(cw && window.WEEKS){
      var iso=isoToday();
      var w=window.WEEKS.find(function(w){return iso>=w.start && iso<=w.end;}), label='This week';
      if(!w){ w=window.WEEKS.find(function(w){return w.start>=iso;}); label='Next up'; }
      if(!w){ w=window.WEEKS[window.WEEKS.length-1]; label='Latest'; }
      cw.innerHTML='📅 <strong>'+label+':</strong> <a href="weeks/week-'+pad(w.n)+'.html">Week '+w.n+' — '+w.title+'</a> · '+w.dates+dayLinks(w, label==='This week');
      cw.hidden=false;
    }
    searchBox();
    if(window.LESSONS){ weekPage(); progressPage(); }
  }

  function el(tag, cls, txt){
    var e=document.createElement(tag); if(cls) e.className=cls; if(txt!=null) e.textContent=txt; return e;
  }
  function isoToday(){ var d=new Date(); return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()); }
  function dayDate(w, i){ // date of day i (0 = Sunday) in the school week that contains w.start
    var p=w.start.split('-'), d=new Date(+p[0], p[1]-1, +p[2]); d.setDate(d.getDate()-d.getDay()+i); return d;
  }
  function inWeek(w, d){ var s=d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()); return s>=w.start && s<=w.end; }

  // ---- home: one link per school day ----
  function dayLinks(w, isNow){
    var t=new Date().getDay();
    return '<div class="day-links">'+DAYS.map(function(d,i){
      if(!inWeek(w, dayDate(w,i))) return '';
      var now=isNow && i===t;
      return '<a class="'+(now?'today':'')+'" href="weeks/week-'+pad(w.n)+'.html#'+d+'">'+(now?'Today · ':'')+d+'</a>';
    }).join('')+'</div>';
  }

  // ---- home: search by day and subject ----
  function searchBox(){
    var inp=document.getElementById('search'), res=document.getElementById('search-results');
    if(!inp) return;
    var asked=false;
    function ready(){ if(!asked){ asked=true; load('search.js', run); } }
    inp.addEventListener('focus', ready);
    inp.addEventListener('input', function(){ ready(); run(); });
    document.addEventListener('click', function(e){ if(e.target!==inp) res.hidden=true; });
    function run(){
      var q=inp.value.trim().toLowerCase().replace(/\s+/g,' ');
      res.innerHTML='';
      if(q.length<2){ res.hidden=true; return; }
      if(!window.SEARCH){ res.appendChild(el('div','note','Loading search…')); res.hidden=false; return; }
      // Match from the start of a word, so "oil" finds oil and not boiling.
      function starts(w){ return new RegExp('(^|[^a-z0-9])'+w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')); }
      function find(low, re){ var m=re.exec(low); return m ? m.index+m[1].length : -1; }
      var words=q.split(' ').map(starts), whole=starts(q), hits=[];
      window.SEARCH.forEach(function(e){
        var low=(e.l=e.l||((e.t||'')+' '+e.x).toLowerCase());
        if(!words.every(function(w){return w.test(low);})) return;
        var at=find(low,whole);
        hits.push({e:e, at:at>-1?at:find(low,words[0]), exact:at>-1});
      });
      hits.sort(function(a,b){ return b.exact-a.exact; }); // stable, so weeks stay in order
      if(!hits.length) res.appendChild(el('div','note','Nothing found. Try one word, such as volume.'));
      hits.slice(0,20).forEach(function(h){
        var e=h.e, a=el('a'); a.href=e.u||('weeks/week-'+pad(e.w)+'.html'+(e.d?'#'+e.d:''));
        a.appendChild(el('strong','',e.t||('Week '+e.w+(e.d?' · '+e.d:'')+' · '+e.s)));
        if(!e.u) a.appendChild(el('span','snip',(h.at>40?'…':'')+((e.t||'')+' '+e.x).trim().slice(Math.max(0,h.at-40),h.at+90)+'…'));
        res.appendChild(a);
      });
      if(hits.length>20) res.appendChild(el('div','note','Showing 20 of '+hits.length+'. Add a word to narrow it.'));
      res.hidden=false;
    }
  }

  // ---- week page ----
  // Same rules as subject_of() in tools/build_site_data.py. Keep the two in step.
  function subjectOf(label){
    var u=label.toUpperCase();
    if(u.indexOf('LITERACY: VOCABULARY')===0) return 'vocab';
    if(u.indexOf('LITERACY: READING')===0) return 'reading';
    if(u.indexOf('LITERACY: WRITING')===0) return 'writing';
    if(u.indexOf('MATH')===0) return 'math';
    if(/^(SCIENCE|ACTIVITIES\/TASKS|ASSESSMENT)/.test(u)) return 'explore';
    if(u.indexOf('MORNING MEETING')===0) return 'sel';
    if(u.indexOf('THIS WEEK')===0) return 'notes';
    if(u.indexOf('CLOSING CIRCLE')===0) return 'closing';
    return '';
  }
  function partOf(label){
    var u=label.toUpperCase();
    if(u.indexOf('SUPPORT BLOCK')>-1) return 'support';
    if(u.indexOf('ACTIVITIES/TASKS')>-1) return 'do';
    if(u.indexOf('STANDARDS')>-1) return 'standards';
    if(u.indexOf('ASSESSMENT')>-1) return 'check';
    return 'do';
  }
  var BAND={vocab:'VOCAB',reading:'READING',writing:'GRAMMAR',math:'MATH',explore:'EXPLORER'};
  var NAMES={notes:"Today's notes",sel:'Morning Meeting',vocab:'Vocabulary and Spelling',reading:'Reading',writing:'Writing and Grammar',math:'Math',explore:'Explore',closing:'Closing Circle'};

  function weekPage(){
    var m=location.pathname.match(/week-(\d\d)(?:\.html)?$/); if(!m) return;
    var wk=parseInt(m[1],10), off=offset(), byKey={};
    window.LESSONS.forEach(function(l){ if(l.w===wk) byKey[l.k]=l; });
    var week=(window.WEEKS||[]).find(function(w){return w.n===wk;});
    var doc=document.querySelector('.doc'); if(!doc||!week) return;

    // Read the plan table once: plan[subject][part] = {label, cells}
    var plan={};
    doc.querySelectorAll('.doc-table tr').forEach(function(tr){
      var c=[].slice.call(tr.children); if(c.length<2) return;
      var label=c[0].textContent.replace(/\s+/g,' ').trim(), s=subjectOf(label); if(!s) return;
      (plan[s]=plan[s]||{})[partOf(label)]={label:c[0].innerHTML, cells:c.slice(1).map(function(x){return x.innerHTML;}), tds:c.slice(1)};
    });

    // Check-off buttons. The same lesson can show in both views, so every button repaints together.
    var buttons=[];
    function paint(){
      var done=store();
      buttons.forEach(function(x){
        var on=!!done[x.key];
        x.b.textContent=(on?'✓ ':'')+(x.name||(on?'Done':'Mark done'));
        x.b.classList.toggle('on',on); x.b.setAttribute('aria-pressed',on);
      });
    }
    function check(key, name){
      var l=byKey[key]; if(!l || off.indexOf(l.s)>=0) return null;
      var b=el('button','check no-print'); b.type='button';
      b.onclick=function(){ var s=store(); if(s[key]) delete s[key]; else s[key]=1; save(s); paint(); };
      buttons.push({b:b, key:key, name:name}); return b;
    }
    function checksFor(s, day){
      var out=[]; if(!BAND[s]) return out;
      var p='w'+pad(wk)+'|', a=check(p+BAND[s]+'|'+day); if(a) out.push(a);
      if(s==='vocab'){ var b=check(p+'SPELL|'+day,'Spelling'); if(b) out.push(b); }
      return out;
    }
    Object.keys(BAND).forEach(function(s){
      var row=plan[s] && plan[s].do; if(!row || row.tds.length!==5) return;
      row.tds.forEach(function(td,i){ checksFor(s,DAYS[i]).reverse().forEach(function(b){ td.insertBefore(b,td.firstChild); }); });
    });

    // Day view
    var lessons=(window.UNIT_LESSONS||{})[wk]||{};
    var bar=el('div','day-bar no-print'), view=el('div','day-view');
    bar.setAttribute('role','group'); bar.setAttribute('aria-label','Choose a day');
    function html(cls, h){ var d=el('div',cls); d.innerHTML=h; return d; }
    function empty(h){ return !h || !h.replace(/<[^>]+>|&nbsp;/g,'').trim(); }
    function fold(title, h){
      if(empty(h)) return null;
      var d=el('details'); d.appendChild(el('summary','',title)); d.appendChild(html('cell',h)); return d;
    }
    function add(parent, child){ if(child) parent.appendChild(child); }
    function lessonBox(x){
      var b=el('div','lesson');
      b.appendChild(el('h4','',x.title));
      if(x.goal) b.appendChild(el('p','goal',x.goal));
      b.appendChild(el('p','',x.plan));
      var row=el('div','links');
      x.links.forEach(function(l){ var a=el('a','btn sm',l[0]); a.href=l[1]; a.target='_blank'; a.rel='noopener'; row.appendChild(a); });
      if(x.links.length) b.appendChild(row);
      if(x.pages) b.appendChild(el('p','meta',x.pages));
      return b;
    }
    function card(s, i){
      var p=plan[s]; if(!p) return null;
      var day=DAYS[i], box=el('section','day-card s-'+s), head=el('div','card-head'), body=el('div','card-body');
      head.appendChild(el('h3','',NAMES[s]));
      checksFor(s,day).forEach(function(b){ head.appendChild(b); });
      var at=function(part){ return p[part] && p[part].cells.length===5 ? p[part].cells[i] : ''; };
      var fresh=(lessons[day]||{})[s==='explore'?'explore':s==='writing'?'writing':'']||[], was=fresh.length?' (October plan)':'';
      if(s==='math' && p.do && p.do.cells.length!==5){
        var g=el('div','strands'); p.do.cells.forEach(function(c){ g.appendChild(html('cell',c)); }); body.appendChild(g);
        add(body, fold('Support block (pick one)', p.support && p.support.cells[0]));
      } else {
        fresh.forEach(function(x){ body.appendChild(lessonBox(x)); });
        // Sunday and Tuesday keep the grammar lesson, so only hide the old plan when a new lesson replaces it.
        if(fresh.length) add(body, fold('Earlier plan for this slot (October)', at('do')));
        else if(!empty(at('do'))) body.appendChild(html('cell',at('do')));
      }
      if(s==='notes' && /^\s*No notes for this day\.?\s*$/.test(body.textContent)) return null;
      if(!body.textContent.trim()) return null;
      add(body, fold('Check for learning'+was, at('check')));
      add(body, fold('Standards'+was, at('standards') || (p.standards && p.standards.cells.length!==5 ? p.standards.cells.join('') : '')));
      if(BAND[s]) add(body, fold('Routines and IXL for the week', p.do && p.do.label));
      box.appendChild(head); box.appendChild(body); return box;
    }
    function show(which, keep){
      var i=DAYS.indexOf(which);
      buttons=buttons.filter(function(x){ return !view.contains(x.b); });
      view.innerHTML='';
      doc.hidden=i>=0; view.hidden=i<0;
      [].forEach.call(bar.children,function(b){ b.setAttribute('aria-pressed', b.dataset.v===which); });
      if(i>=0){
        var d=dayDate(week,i);
        view.appendChild(el('h2','',d.toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'})));
        if(!inWeek(week,d)) view.appendChild(el('p','meta','This day is outside the dates on this plan.'));
        ['notes','sel','vocab','reading','writing','math','explore','closing'].forEach(function(s){ add(view, card(s,i)); });
      }
      paint();
      if(keep){
        try{ localStorage.setItem('g5-view', i>=0?'day':'week'); }catch(e){}
        history.replaceState(null,'', '#'+which);
      }
    }
    DAYS.concat('Week').forEach(function(v){
      var b=el('button','',v==='Week'?'Whole week':v); b.type='button'; b.dataset.v=v;
      b.onclick=function(){ show(v,true); }; bar.appendChild(b);
    });
    doc.parentNode.insertBefore(bar,doc); doc.parentNode.insertBefore(view,doc);
    function start(){
      var h=location.hash.slice(1); if(DAYS.indexOf(h)>=0||h==='Week') return h;
      var v=null; try{ v=localStorage.getItem('g5-view'); }catch(e){}
      if(v==='week') return 'Week';
      var t=new Date(); if(inWeek(week,t) && t.getDay()<5) return DAYS[t.getDay()];
      return DAYS.find(function(d,i){return inWeek(week,dayDate(week,i));})||'Sun';
    }
    window.addEventListener('hashchange',function(){ show(start()); });
    show(start());
  }

  // ---- progress page ----
  function progressPage(){
    var ov=document.getElementById('prog-overall'); if(!ov) return;
    var ALLSUBJ=['Reading','Spelling','Vocabulary','Grammar','Writing','Math','Explorer'];
    render();
    function active(){ var off=offset(); return window.LESSONS.filter(function(l){return off.indexOf(l.s)<0;}); }
    function bar(d,t,c){ var p=t?Math.round(100*d/t):0;
      return '<div class="bar"><div style="width:'+p+'%'+(c?';background:'+c:'')+'"></div></div>'; }
    function render(){
      var off=offset(), done=store(), L=active();
      // chips
      document.getElementById('subj-filter').innerHTML=ALLSUBJ.map(function(s){
        var on=off.indexOf(s)<0;
        return '<button class="chip'+(on?' on':'')+'" style="--chip-c:'+SUBJ_COLORS[s]+'" data-s="'+s+'">'+(on?'✓ ':'')+s+'</button>';
      }).join('');
      document.querySelectorAll('#subj-filter .chip').forEach(function(ch){
        ch.onclick=function(){
          var o=offset(), s=ch.dataset.s, i=o.indexOf(s);
          if(i<0) o.push(s); else o.splice(i,1);
          saveOff(o); render();
        };
      });
      var dn=L.filter(function(l){return done[l.k];}).length;
      ov.innerHTML='<div class="prog-card"><strong>Whole year ('+L.length+' items tracked)</strong>'+bar(dn,L.length)+'<div class="prog-num">'+dn+' / '+L.length+' · '+(L.length?Math.round(100*dn/L.length):0)+'%</div></div>';
      // tabs
      document.querySelectorAll('.tab').forEach(function(t){
        t.onclick=function(){
          document.querySelectorAll('.tab').forEach(function(x){x.classList.toggle('active',x===t);});
          ['week','subject','unit'].forEach(function(k){ document.getElementById('tab-'+k).hidden=(t.dataset.tab!==k); });
        };
      });
      drawTab('week', function(l){return l.w;}, function(w){
        var meta=(window.WEEKS||[]).find(function(x){return x.n==w;})||{};
        return 'Week '+w+' — '+(meta.title||''); }, function(w){return 'weeks/week-'+pad(w)+'.html';});
      drawTab('subject', function(l){return l.s;}, function(s){return s;}, null, SUBJ_COLORS);
      drawTab('unit', function(l){return l.u;}, function(u){return 'Unit '+u+' — '+UNITS[u];}, null);
    }
    function drawTab(tab, keyf, titlef, urlf, colors){
      var done=store(), L=active(), groups={}, order=[];
      L.forEach(function(l){ var k=keyf(l); if(!groups[k]){groups[k]=[];order.push(k);} groups[k].push(l); });
      var el=document.getElementById('tab-'+tab);
      el.innerHTML=order.map(function(k){
        var g=groups[k], d=g.filter(function(l){return done[l.k];}).length;
        var c=colors?colors[k]:null;
        return '<div class="drill" data-k="'+k+'"><button><span class="arrow">▸</span><span class="ttl">'+titlef(k)+'</span>'
          +bar(d,g.length,c)+'<span class="prog-num">'+d+' / '+g.length+'</span>'
          +(urlf?'<a class="btn sm" href="'+urlf(k)+'" onclick="event.stopPropagation()">open</a>':'')+'</button>'
          +'<div class="drill-body"></div></div>';
      }).join('');
      el.querySelectorAll('.drill').forEach(function(dr){
        dr.querySelector('button').onclick=function(e){
          if(e.target.tagName==='A') return;
          var open=dr.classList.toggle('open');
          dr.querySelector('.arrow').textContent=open?'▾':'▸';
          if(open) fillDrill(dr, groups[dr.dataset.k], tab);
        };
      });
    }
    function fillDrill(dr, items, tab){
      var done=store();
      dr.querySelector('.drill-body').innerHTML=items.map(function(l){
        var chk=done[l.k]?'checked':'';
        var sub=(tab==='subject'?'Week '+l.w+' · ':'')+(tab!=='subject'?l.s+' · ':'')+l.d;
        return '<label class="'+(chk?'dn':'')+'"><input type="checkbox" data-k="'+l.k+'" '+chk+'> <span class="sub">'+sub+'</span> '+l.t
          +' <a class="sub" href="weeks/week-'+pad(l.w)+'.html">↗</a></label>';
      }).join('');
      dr.querySelectorAll('input[type=checkbox]').forEach(function(cb){
        cb.onchange=function(){
          var s=store();
          if(cb.checked) s[cb.dataset.k]=1; else delete s[cb.dataset.k];
          save(s);
          cb.parentElement.classList.toggle('dn', cb.checked);
          // refresh bars without collapsing
          var openKeys=[].map.call(document.querySelectorAll('.drill.open'),function(d){return d.dataset.k;});
          render();
          openKeys.forEach(function(k){
            document.querySelectorAll('.drill[data-k="'+k+'"]').forEach(function(d){
              d.classList.add('open'); d.querySelector('.arrow').textContent='▾';
              var tab=d.parentElement.id.replace('tab-','');
              var done2=store(), off=offset();
              var items2=window.LESSONS.filter(function(l){ if(off.indexOf(l.s)>=0) return false;
                return String(tab==='week'?l.w:tab==='subject'?l.s:l.u)===String(k); });
              fillDrill(d, items2, tab);
            });
          });
        };
      });
    }
  }
})();
