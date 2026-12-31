(() => {
  const E = globalThis.TripEngine, DATA = globalThis.TRIP_DATA, $ = id => document.getElementById(id);
  const WEEK = '일월화수목금토', SHOW = 6;
  let trips = [], selected = 0, budget = null, expanded = false;

  // 모든 글자는 textContent로만 넣는다.
  function el(tag, cls, ...kids) { const n = document.createElement(tag); if (cls) n.className = cls; n.append(...kids.filter(k => k !== null && k !== '')); return n; }
  const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date());
  const short = iso => `${iso.startsWith('2028') ? '2028년 ' : ''}${+iso.slice(5, 7)}/${+iso.slice(8)}(${WEEK[E.describe(E.toMs(iso)).weekday]})`;
  const miss = (v, unit) => v === null ? '자료 없음' : `${v}${unit}`;

  function field(id, min, max, unit) {
    const r = E.parseWhole($(id).value.replace(/^\s*(\d),(\d{3})\s*$/, '$1$2'), min, max);
    $(id + '-msg').textContent = r.error ? `${min}~${max.toLocaleString()} 사이 숫자만 넣어 주세요.` : '';
    $(id).setAttribute('aria-invalid', String(!!r.error));
    return r;
  }

  function tripCard(t, i) {
    const input = el('input'); input.type = 'radio'; input.name = 'trip'; input.checked = i === selected;
    input.addEventListener('change', () => { selected = i; expanded = false; renderPlaces(); });
    const days = el('ul', 'days', ...t.days.map(d => {
      const li = el('li', !d.off ? 'leave' : d.holiday || d.weekday === 0 ? 'red' : 'blue', String(+d.iso.slice(8)), el('small', '', d.off ? WEEK[d.weekday] : '연차'));
      if (d.holiday) li.title = d.holiday;
      return li;
    }));
    const leave = t.days.filter(d => !d.off).map(d => short(d.iso)), names = [...new Set(t.days.map(d => d.holiday).filter(Boolean))];
    return el('label', 'trip', input, el('strong', '', `${t.length}일 쉬기`), el('span', 'when', `${short(t.start)} ~ ${short(t.end)}`), days,
      el('p', '', leave.length ? `연차 ${leave.length}일: ${leave.join(', ')}` : '연차를 쓰지 않아요'),
      names.length ? el('p', '', `낀 공휴일: ${names.join(', ')}`) : null);
  }

  function costLines(place) {
    const c = place.cost, out = [];
    if (c) {
      const by = el('a', '', c.by), v = E.budgetVerdict(c.won, budget); by.href = c.url; by.rel = 'noreferrer';
      const p = el('p', '', `다녀온 사람은 1인 ${c.nights}박 ${c.nights + 1}일에 ${c.won.toLocaleString('ko-KR')}원 (`, by, `, ${c.year}년 영상, ${c.note}). `);
      if (v) p.append(el('span', `verdict ${v}`, `이 ${c.nights}박 ${c.nights + 1}일 경비는 내 예산${v === 'ok' ? ' 이하예요' : '보다 많아요'}`));
      const more = el('a', '', `${place.name.replace(/\(.*/, '')} 자세히 보기`); more.href = `/${place.id}/`;
      out.push(p, el('p', '', more));
    } else if (budget) out.push(el('p', 'sub', '다녀온 사람의 경비는 아직 찾지 못했어요.'));
    return out;
  }

  function placeCard({ place, weather, score }, trip) {
    const fly = place.realTime ? `직항 ${place.realTime}` : place.estHours ? `비행 약 ${place.estHours}시간` : '국내';
    const why = score === null ? '비 자료가 없어 순위를 매기지 않았어요.' : `${weather.max < 0 ? '몹시 춥고' : weather.max < 10 ? '춥고' : weather.max < 18 ? '쌀쌀하고' : weather.max > 30 ? '덥고' : '활동하기 좋은 기온이고'} 비 온 날이 ${weather.days <= 7 ? '적은' : weather.days <= 13 ? '보통인' : '많은'} 때예요.`;
    return el('article', 'place', el('h3', '', place.name, ' ', el('small', '', place.country === place.name || place.country === '국내' ? fly : `${place.country} · ${fly}`)),
      el('p', '', why),
      el('p', 'sub', `낮 ${miss(weather.max, '도')} · 밤 ${miss(weather.min, '도')} · 비 ${miss(weather.rain, 'mm')} · 비 온 날 ${miss(weather.days, '일')}${weather.days === null ? '' : place.rainDef ? `(${place.rainDef}mm 이상)` : '(세는 기준 자료 없음)'} · 통계 ${place.period || '기간 자료 없음'}`),
      ...costLines(place));
  }

  function renderPlaces() {
    const box = $('places'), trip = trips[selected]; box.replaceChildren();
    if (!trip) { $('places-note').textContent = ''; return; }
    const { month, main, near } = E.rankPlaces(DATA, trip);
    $('places-note').textContent = `${short(trip.start)}부터 ${trip.length}일, ${month}월 평균 날씨가 좋은 순서예요.`;
    box.append(...(expanded ? main : main.slice(0, SHOW)).map(r => placeCard(r, trip)));
    const hidden = Math.max(0, main.length - SHOW) + Math.max(0, near.length - 3);
    if (near.length) box.append(el('h3', 'group', '가까운 곳에서 느긋하게'), ...near.slice(0, expanded ? near.length : 3).map(r => placeCard(r, trip)));
    if (!expanded && hidden) {
      const b = el('button', '', `${hidden}곳 더 보기`); b.type = 'button';
      b.addEventListener('click', () => { expanded = true; renderPlaces(); const h = box.children[Math.min(SHOW, main.length)]; h.tabIndex = -1; h.focus(); }); box.append(b);
    }
  }

  function update() {
    const leave = field('leave', 0, 10), money = field('budget', 1, 9999);
    if (leave.empty || leave.error) { if (leave.empty) $('leave-msg').textContent = '연차 수를 넣어 주세요. 없으면 0을 넣으세요.'; trips = []; $('notice').textContent = ''; $('trips').replaceChildren(); renderPlaces(); return; }
    const month = +$('month').value, args = { month, today: today() };
    budget = money.empty || money.error ? null : money.value * 10000;
    const key = trips[selected] && trips[selected].start + trips[selected].end;
    trips = E.findTrips({ leave: leave.value, ...args });
    selected = Math.max(0, trips.findIndex(t => t.start + t.end === key)); expanded = false;
    let notice = '';
    if (!trips.length) notice = args.month ? '이 달에는 남은 날짜가 없어요. 다른 달을 골라 주세요.' : '2027년에 남은 날짜가 없어요.';
    else if (trips.every(E.isPlainWeekend)) {
      const one = E.findTrips({ leave: 1, ...args })[0];
      notice = `이 달은 공휴일 연휴가 없어요.${one ? ` 연차 1일이면 ${one.length}일을 쉴 수 있어요.` : ''}`;
    }
    $('notice').textContent = notice;
    $('trips').replaceChildren(...trips.map(tripCard));
    renderPlaces();
  }

  for (let m = 1; m <= 12; m++) { const o = el('option', '', `${m}월`); o.value = m; $('month').append(o); }
  $('form').addEventListener('input', update);
  $('form').addEventListener('submit', e => { e.preventDefault(); update(); });
  update();
})();
