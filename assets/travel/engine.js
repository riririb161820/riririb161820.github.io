// 날짜·여행지 계산. 화면과 분리된 순수 함수만 둔다.
(() => {
  const DAY = 86400000;
  // 한국천문연구원 2027년 달력자료. 2028-01-01은 토요일이라 따로 넣지 않아도 쉬는 날이다.
  const HOLIDAYS = {
    '2027-01-01': '새해 첫날', '2027-02-06': '설날 연휴', '2027-02-07': '설날', '2027-02-08': '설날 연휴',
    '2027-02-09': '설날 대체공휴일', '2027-03-01': '3·1절', '2027-05-01': '노동절', '2027-05-03': '노동절 대체공휴일',
    '2027-05-05': '어린이날', '2027-05-13': '부처님오신날', '2027-06-06': '현충일', '2027-07-17': '제헌절',
    '2027-07-19': '제헌절 대체공휴일', '2027-08-15': '광복절', '2027-08-16': '광복절 대체공휴일',
    '2027-09-14': '추석 연휴', '2027-09-15': '추석', '2027-09-16': '추석 연휴', '2027-10-03': '개천절',
    '2027-10-04': '개천절 대체공휴일', '2027-10-09': '한글날', '2027-10-11': '한글날 대체공휴일',
    '2027-12-25': '성탄절', '2027-12-27': '성탄절 대체공휴일',
  };
  const toMs = iso => Date.parse(iso + 'T00:00:00Z');
  const toIso = ms => new Date(ms).toISOString().slice(0, 10);
  const weekday = ms => new Date(ms).getUTCDay();

  function describe(ms) {
    const iso = toIso(ms), w = weekday(ms), holiday = HOLIDAYS[iso] || null;
    return { iso, weekday: w, holiday, off: w === 0 || w === 6 || holiday !== null };
  }

  // 앞뒤로 쉬는 날이 더 붙어 있으면 잘린 조각이므로 후보로 삼지 않는다.
  function allTrips(leave, today) {
    const trips = [], first = Math.max(toMs('2027-01-01'), toMs(today)), last = toMs('2027-12-31'), limit = toMs('2028-01-31');
    for (let start = first; start <= last; start += DAY) {
      if (start > first && describe(start - DAY).off) continue;
      const days = [];
      let used = 0;
      for (let t = start; t <= limit; t += DAY) {
        const day = describe(t);
        if (!day.off && ++used > leave) break;
        days.push(day);
        if (days.length >= 2 && used < days.length && !describe(t + DAY).off) {
          trips.push({ start: days[0].iso, end: day.iso, length: days.length, leave: used, days: days.slice() });
        }
      }
    }
    return trips;
  }

  function findTrips({ leave, month = 0, today = '2027-01-01', max = 5 }) {
    const prefix = `2027-${String(month).padStart(2, '0')}`;
    const pool = allTrips(leave, today)
      .filter(t => !month || t.days.filter(d => d.iso.startsWith(prefix)).length * 2 >= t.length
        || (t.length <= 4 && t.days.some(d => d.iso.startsWith(prefix) && isWeekdayHoliday(d))))
      .sort((a, b) => b.length - a.length || a.leave - b.leave || (a.start < b.start ? -1 : 1));
    const picked = [];
    for (const t of pool) {
      if (picked.length === max) break;
      if (picked.every(p => t.end < p.start || t.start > p.end)) picked.push(t);
    }
    return picked;
  }

  // 기준일(설날, 발렌타인데이 등)이 낀 휴일 중 가장 긴 것. 같으면 연차를 적게, 그다음 빨리 시작하는 것.
  function tripAround(anchor, leave, today = '2027-01-01') {
    return allTrips(leave, today).filter(t => t.start <= anchor && anchor <= t.end)
      .sort((a, b) => b.length - a.length || a.leave - b.leave || (a.start < b.start ? -1 : 1))[0] || null;
  }

  const isWeekdayHoliday = d => d.holiday !== null && d.weekday > 0 && d.weekday < 6;
  const hasWeekdayHoliday = trip => trip.days.some(isWeekdayHoliday);
  const isPlainWeekend = trip => trip.leave === 0 && !hasWeekdayHoliday(trip);

  // 쉬는 날이 가장 많은 달. 같으면 시작 달.
  function mainMonth(trip) {
    const count = new Map();
    for (const d of trip.days) count.set(+d.iso.slice(5, 7), (count.get(+d.iso.slice(5, 7)) || 0) + 1);
    return [...count].reduce((a, b) => (b[1] > a[1] ? b : a))[0];
  }

  function weatherScore({ max, days }) {
    if (max === null || days === null) return null;
    return Math.max(0, 18 - max, max - 30) + days * 0.5;
  }

  function rankPlaces(places, trip) {
    const month = mainMonth(trip);
    const ranked = places.filter(p => p.minDays <= trip.length)
      .map(place => ({ place, weather: place.months[month - 1], score: weatherScore(place.months[month - 1]) }))
      .sort((a, b) => (a.score === null) - (b.score === null) || a.score - b.score);
    const split = trip.length >= 5;
    return { month, main: ranked.filter(r => !split || r.place.minDays > 2), near: split ? ranked.filter(r => r.place.minDays === 2) : [] };
  }

  // 낮 평균 최고기온 10~30도, 비 온 날 13일 이하일 때만 권한다.
  const suits = ({ max, days }) => max !== null && days !== null && max >= 10 && max <= 30 && days <= 13;

  // 그 날짜에 쓴 글이 있는 도시를 먼저, 그다음 글이 있고 날씨가 맞는 도시, 나머지는 날씨가 맞는 순서로 고른다.
  function pickPlaces(places, trip, articles) {
    const month = mainMonth(trip), hit = articles.filter(x => trip.start <= x.anchor && x.anchor <= trip.end);
    const fit = places.filter(p => p.minDays <= trip.length).map(place => ({ place, weather: place.months[month - 1] }));
    const good = fit.filter(r => suits(r.weather)).sort((a, b) => weatherScore(a.weather) - weatherScore(b.weather));
    const lead = hit.map(article => ({ ...fit.find(r => r.place.id === article.city), article })).filter(r => r.place);
    const guides = [...lead, ...good.filter(r => r.place.cost && !hit.some(x => x.city === r.place.id))];
    return { month, guides, others: good.filter(r => !r.place.cost), left: fit.filter(r => !suits(r.weather) && !lead.some(x => x.place === r.place)).length };
  }

  const budgetVerdict = (won, budgetWon) => !won || !budgetWon ? null : won <= budgetWon ? 'ok' : 'over';

  function parseWhole(text, min, max) {
    const s = String(text).trim();
    if (s === '') return { empty: true };
    if (!/^\d{1,6}$/.test(s) || +s < min || +s > max) return { error: true };
    return { value: +s };
  }

  globalThis.TripEngine = { HOLIDAYS, describe, toMs, toIso, findTrips, tripAround, isPlainWeekend, hasWeekdayHoliday, mainMonth, weatherScore, rankPlaces, suits, pickPlaces, budgetVerdict, parseWhole };
})();
