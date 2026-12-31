// 한국 날짜로 지난 내용을 숨긴다. data-start: 출발일부터 숨김, data-last: 이 날까지 보임, template[data-from]: 이 날부터 꺼내 보임.
(() => {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date()), all = s => document.querySelectorAll(s);
  for (const n of all('template[data-from]')) if (today >= n.dataset.from) n.replaceWith(n.content);
  for (const n of all('[data-start]')) n.hidden = n.dataset.start <= today;
  for (const n of all('[data-last]')) n.hidden = today > n.dataset.last;
  for (const n of all('.occ')) n.hidden = [...n.querySelectorAll('[data-start]')].every(x => x.hidden);
})();
