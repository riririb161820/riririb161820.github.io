(() => {
  const E = globalThis.TripEngine, DATA = globalThis.TRIP_DATA, G = globalThis.TRIP_GUIDES, $ = id => document.getElementById(id);
  const WEEK = '일월화수목금토', SHOW = 4;
  let leave = 2, trips = [], selected = 0, budget = null, anchor = null, stick = false;

  // 모든 글자는 textContent로만 넣는다.
  function el(tag, cls, ...kids) { const n = document.createElement(tag); if (cls) n.className = cls; n.append(...kids.filter(k => k !== null && k !== '')); return n; }
  function link(href, text, cls) { const a = el('a', cls || '', text); a.href = href; a.rel = 'noreferrer'; return a; }
  const korea = ms => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date(ms));
  // 오늘 떠나는 날짜는 보이지 않는다.
  const from = () => korea(Date.now() + 864e5);
  const week = iso => WEEK[E.describe(E.toMs(iso)).weekday], short = iso => `${iso.startsWith('2028') ? '2028년 ' : ''}${+iso.slice(5, 7)}/${+iso.slice(8)}(${week(iso)})`;
  const names = t => [...new Set(t.days.map(d => d.holiday).filter(Boolean).map(n => n.replace(/ (연휴|대체공휴일)$/, '')))];
  const hour = h => { const m = Math.round(h * 2) * 30; return `약 ${Math.floor(m / 60)}시간${m % 60 ? ' 30분' : ''}`; };
  const fly = p => p.realTime ? `직항 ${p.realTime}` : p.estHours ? `비행 ${hour(p.estHours)}` : '국내';
  const city = p => p.name.replace(/\(.*/, '');

  function leaf(t, i) {
    const input = el('input'); input.type = 'radio'; input.name = 'trip'; input.checked = i === selected;
    input.addEventListener('change', () => { selected = i; stick = !!anchor && t.start <= anchor && anchor <= t.end; renderResult(); });
    const a = t.start, b = t.end, same = a.slice(5, 7) === b.slice(5, 7);
    return el('label', 'leaf', input, el('i', '', `${+a.slice(5, 7)}월`), el('b', '', `${+a.slice(8)}`, el('em', '', '~'), same ? `${+b.slice(8)}` : `${+b.slice(5, 7)}/${+b.slice(8)}`),
      el('strong', '', `${t.length}일`), el('span', '', names(t).join(', ') || '주말'));
  }

  function shot(p) {
    const img = el('img'); img.src = p.src; img.alt = p.alt; img.width = p.w; img.height = p.h;
    return el('figure', '', img, el('figcaption', '', `${p.alt}. 사진: `, link(p.byUrl, p.by), ', ', link(p.licUrl, p.lic), ', 일부만 보임'));
  }

  function guide({ place, weather, article }, month) {
    const c = place.cost, v = E.budgetVerdict(c.won, budget), info = article || { file: `/${place.id}/`, title: `${city(place)}, 언제 가면 좋을까`, photo: G.cities[place.id] };
    const money = el('p', 'won', el('b', '', `${c.won.toLocaleString('ko-KR')}원`), ` 1인 ${c.nights}박 ${c.nights + 1}일, `, link(c.url, c.by), ` (${c.year}년 영상, ${c.note})`);
    if (v) money.append(el('span', `verdict ${v}`, v === 'ok' ? '내 예산 이하' : '내 예산보다 많음'));
    return el('article', 'guide', shot(info.photo), el('h3', '', link(info.file, info.title)),
      el('p', 'sub', `${city(place)} · ${fly(place)} · ${month}월 평균 낮 ${weather.max}도, 밤 ${weather.min}도`), money);
  }

  function renderResult() {
    const box = $('result'), t = trips[selected]; box.replaceChildren();
    if (!t) return;
    const { month, guides, others, left } = E.pickPlaces(DATA, t, G.articles), off = t.days.filter(d => !d.off).map(d => short(d.iso));
    const days = el('ul', 'days', ...t.days.map(d => el('li', !d.off ? 'leave' : d.holiday || d.weekday === 0 ? 'red' : 'blue', String(+d.iso.slice(8)), el('small', '', d.off ? WEEK[d.weekday] : '연차'))));
    box.append(el('div', 'when', el('h2', '', `${short(t.start)}~${short(t.end)}, ${t.length}일`), days, el('p', '', off.length ? `연차 ${off.length}일: ${off.join(', ')}` : '연차를 쓰지 않아요')));
    if (guides.length) box.append(el('div', `guides n${Math.min(3, guides.length)}`, ...guides.map(g => guide(g, month))));
    const near = t.length < 5 ? `${t.length}일로는 짧은 먼 도시도 뺐어요. ` : '', skip = near + (left ? `너무 덥거나 춥거나 비가 잦은 ${left}곳은 뺐어요.` : '');
    if (others.length) {
      const list = el('ul', 'others', ...others.map(({ place, weather }, i) => { const li = el('li', '', el('b', '', city(place)), el('span', '', place.country === place.name || place.country === '국내' ? fly(place) : `${place.country}, ${fly(place)}`), el('span', '', `낮 ${weather.max}도, 밤 ${weather.min}도`), el('span', '', `비 온 날 ${weather.days}일`)); li.hidden = i >= SHOW; return li; }));
      const part = el('div', 'rest', el('div', '', el('h3', '', guides.length ? '날씨가 맞는 다른 도시' : `${month}월에 날씨가 맞는 도시`), el('p', 'sub', `글은 아직 없고 ${month}월 평균 날씨만 봤습니다. ${skip}`)), list);
      if (others.length > SHOW) { const b = el('button', 'text-btn', `${others.length - SHOW}곳 더 보기`); b.type = 'button'; b.addEventListener('click', () => { const first = list.children[SHOW]; for (const li of list.children) li.hidden = false; first.tabIndex = -1; first.focus(); b.remove(); }); list.after(b); }
      box.append(part);
    } else if (!guides.length) box.append(el('p', 'none', `${month}월에는 스무 곳 가운데 권할 만한 곳이 없어요. ${skip} 다른 날짜를 골라 보세요.`));
    else if (skip) box.append(el('p', 'sub', skip));
  }

  function update() {
    const money = E.parseWhole($('budget').value.replace(/^\s*(\d),(\d{3})\s*$/, '$1$2'), 1, 9999), month = +$('month').value, args = { month, today: from() };
    $('budget-msg').textContent = money.error ? '예산은 1~9,999 사이 숫자만 넣어 주세요.' : ''; $('budget').setAttribute('aria-invalid', String(!!money.error));
    budget = money.empty || money.error ? null : money.value * 10000;
    $('leave').textContent = leave; document.querySelector('h1').setAttribute('aria-label', `내 연차 ${leave}일로 어디 갈까`); $('less').disabled = leave === 0; $('add').disabled = leave === 10;
    const key = trips[selected] && trips[selected].start + trips[selected].end;
    trips = E.findTrips({ leave, ...args });
    // 연휴별에서 고른 연휴는 연차를 바꿔도 남긴다.
    const pinned = anchor && E.tripAround(anchor, leave, from());
    if (pinned) trips = [pinned, ...trips.filter(t => t.end < pinned.start || t.start > pinned.end)].slice(0, 5);
    // 오래 쉬는 다섯 번을 골라 빠른 날짜부터 놓고, 그 날짜에 쓴 글이 있는 것, 없으면 공휴일 연휴를 먼저 연다.
    trips.sort((a, b) => a.start < b.start ? -1 : 1);
    const at = f => trips.findIndex(f), has = t => G.articles.some(x => t.start <= x.anchor && x.anchor <= t.end);
    selected = Math.max(0, [at(t => t.start + t.end === key), stick && pinned ? trips.indexOf(pinned) : -1, at(has), at(E.hasWeekdayHoliday)].find(i => i >= 0) ?? 0);
    let notice = '';
    if (!trips.length) notice = month ? '이 달에는 남은 날짜가 없어요. 다른 달을 골라 주세요.' : '2027년에 남은 날짜가 없어요.';
    else if (trips.every(E.isPlainWeekend)) { const one = E.findTrips({ leave: 1, ...args })[0]; notice = `이 달은 공휴일 연휴가 없어요.${one ? ` 연차 1일이면 ${one.length}일을 쉴 수 있어요.` : ''}`; }
    if (anchor && stick && !pinned) notice = '이 연차로는 고른 연휴를 이어 쉴 수 없어요. 연차를 늘리면 다시 나와요.';
    $('notice').textContent = notice;
    $('trips').replaceChildren(...trips.map(leaf)); renderResult();
    const on = $('trips').children[selected]; $('trips').scrollLeft = on ? on.offsetLeft - 20 : 0;
  }

  for (let m = +from().slice(0, 4) > 2027 ? 13 : +from().slice(5, 7); m <= 12; m++) { const o = el('option', '', `${m}월`); o.value = m; $('month').append(o); }
  const step = n => () => { leave = Math.min(10, Math.max(0, leave + n)); if (!stick) anchor = null; trips = []; update(); };
  $('less').addEventListener('click', step(-1)); $('add').addEventListener('click', step(1));
  $('form').addEventListener('input', e => { if (e.target.name === 'trip') return; if (e.target.id === 'month') { anchor = null; stick = false; trips = []; } update(); });
  $('form').addEventListener('submit', e => e.preventDefault());
  for (const a of document.querySelectorAll('.pick')) a.addEventListener('click', () => {
    const t = [0, 1].map(l => E.tripAround(a.dataset.anchor, l, from())).find(Boolean); if (!t) return;
    leave = t.leave; $('month').value = '0'; anchor = a.dataset.anchor; stick = true; trips = []; update();
  });
  update();
})();
