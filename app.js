// 온라인 단어장 SPA
(function(){
  const $ = s => document.querySelector(s);
  const $$ = s => Array.from(document.querySelectorAll(s));
  const VIEWS = $$("[data-view]");
  const YEAR = new Date().getFullYear();
  $("#year").textContent = YEAR;

  const LS_KEY = 'ov_sets'; // [{id, createdAt, words:[{en,kr}]}]

  function loadSets(){
    try{ return JSON.parse(localStorage.getItem(LS_KEY) || '[]'); }catch(e){ return [] }
  }
  function saveSets(sets){ localStorage.setItem(LS_KEY, JSON.stringify(sets)); }

  function nav(viewId){
    VIEWS.forEach(v => v.hidden = true);
    $("#view-" + viewId).hidden = false;
    window.scrollTo({top:0, behavior:'instant'});
  }

  // 홈 버튼 이동
  $$('[data-nav]').forEach(btn=>{
    btn.addEventListener('click', e=>{
      const target = btn.getAttribute('data-nav');
      if(target==='study'){ renderStudyList(); }
      nav(target);
    });
  });

  // 1) 단어장 생성
  const input = $('#input-words');
  const helper = $('#helper');
  const btnCreateNext = $('#btn-create-next');
  input.addEventListener('input', ()=>{
    // 콜론(:) 포함 라인 검출
    const lines = input.value.split(/\r?\n/).map(l=>l.trim()).filter(Boolean);
    const hasColon = lines.some(l => l.includes(':'));
    helper.style.color = hasColon ? '#ff9aa2' : '';
  });

  btnCreateNext.addEventListener('click', ()=>{
    const lines = input.value.split(/\r?\n/).map(l=>l.trim()).filter(Boolean);
    if(lines.length===0){ input.focus(); return; }

    // 유효성 체크
    const errors = [];
    const items = [];
    lines.forEach((l,idx)=>{
      if(l.includes(':')){
        errors.push(`${idx+1}행: 콜론(:) 대신 세미콜론(;) 사용`);
        return;
      }
      const parts = l.split(';');
      if(parts.length !== 2){
        errors.push(`${idx+1}행: '영단어; 한국어 뜻' 형식 아님`);
        return;
      }
      const en = parts[0].trim(); const kr = parts[1].trim();
      if(!en || !kr){ errors.push(`${idx+1}행: 빈 항목 존재`); return; }
      items.push({en, kr});
    });

    if(errors.length){
      alert('형식을 확인하세요:\n\n' + errors.slice(0,8).join('\n') + (errors.length>8?'\n...':''));
      return;
    }

    // 처리 화면으로 이동 + 진행바 애니메이션
    nav('processing');
    const bar = $('#progress-bar');
    const label = $('#progress-label');
    let pct = 0;
    const totalMs = Math.min(2200, Math.max(900, items.length * 80 + 800)); // 라인 수에 따른 가짜 진행시간
    const start = performance.now();

    function frame(now){
      const elapsed = now - start;
      pct = Math.min(100, Math.round(elapsed / totalMs * 100));
      bar.style.width = pct + '%';
      label.textContent = pct + '%';
      if(pct < 100) requestAnimationFrame(frame);
      else setTimeout(()=>{
        // 저장
        const sets = loadSets();
        const id = (sets.length? Math.max(...sets.map(s=>s.id))+1 : 1);
        sets.push({ id, createdAt: new Date().toISOString(), words: items });
        saveSets(sets);
        // 완료 뷰
        $('#created-summary').textContent = `새로운 단어장 생성: ${items.length}개 항목`;
        nav('created');
        input.value=''; // 입력 초기화
      }, 200);
    }
    requestAnimationFrame(frame);
  });

  // 2) 외우기: 목록
  const listEl = $('#study-list');
  const emptyHint = $('#empty-hint');

  function renderStudyList(){
    const sets = loadSets();
    listEl.innerHTML = '';
    if(!sets.length){
      emptyHint.hidden = false;
      return;
    }
    emptyHint.hidden = true;
    sets.slice().reverse().forEach(set=>{
      const date = new Date(set.createdAt);
      const meta = `${set.words.length}개 · ${date.toLocaleString()}`;
      const div = document.createElement('div');
      div.className = 'item';
      div.innerHTML = \`
        <div>
          <div><strong>단어장 #\${set.id}</strong></div>
          <div class="meta">\${meta}</div>
        </div>
        <div class="row">
          <button class="btn small" data-id="\${set.id}" data-act="open">열기</button>
          <button class="btn small ghost" data-id="\${set.id}" data-act="delete">삭제</button>
        </div>
      \`;
      listEl.appendChild(div);
    });
  }

  listEl.addEventListener('click', (e)=>{
    const btn = e.target.closest('button'); if(!btn) return;
    const id = Number(btn.getAttribute('data-id'));
    const act = btn.getAttribute('data-act');
    const sets = loadSets();
    const idx = sets.findIndex(s=>s.id===id);
    if(idx<0) return;

    if(act==='delete'){
      if(confirm('이 단어장을 삭제할까요?')){
        sets.splice(idx,1); saveSets(sets); renderStudyList();
      }
      return;
    }
    if(act==='open'){
      currentSet = sets[idx];
      $('#start-title').textContent = `단어장 #${currentSet.id} — 시작할까요?`;
      nav('start-confirm');
    }
  });

  // 3) 외우기: 시작/학습
  let currentSet = null;
  let index = 0;
  const btnYes = $('#btn-start-yes');
  const btnNo = $('#btn-start-no');
  const meta = $('#study-meta');
  const enEl = $('#word-en');
  const krEl = $('#word-kr');
  const tape = $('#tape');
  const btnPrev = $('#btn-prev');
  const btnNext = $('#btn-next');

  btnNo.addEventListener('click', ()=> nav('study'));

  btnYes.addEventListener('click', ()=>{
    if(!currentSet) return nav('study');
    index = 0;
    tape.classList.remove('revealed');
    renderCard();
    nav('study');
  });

  function renderCard(){
    const total = currentSet.words.length;
    const item = currentSet.words[index];
    meta.textContent = `단어장 #${currentSet.id} · ${index+1}/${total}`;
    enEl.textContent = item.en;
    krEl.textContent = item.kr;
  }

  tape.addEventListener('click', ()=>{
    tape.classList.toggle('revealed');
  });

  function step(delta){
    if(!currentSet) return;
    const total = currentSet.words.length;
    index = (index + delta + total) % total;
    tape.classList.remove('revealed');
    renderCard();
  }
  btnPrev.addEventListener('click', ()=> step(-1));
  btnNext.addEventListener('click', ()=> step(1));

  // 초기 진입
  nav('home');
})();