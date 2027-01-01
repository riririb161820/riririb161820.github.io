// 좁은 화면에서는 목차를 접어 둔다.
if (matchMedia('(max-width: 860px)').matches) document.querySelector('.toc')?.removeAttribute('open');
// 넣은 예산 이하인 경비에 표시한다. 입력값은 저장하거나 보내지 않는다.
(() => {
  const input = document.getElementById('budget'), msg = document.getElementById('budget-msg');
  input.addEventListener('input', () => {
    const s = input.value.trim().replace(/^(\d),(\d{3})$/, '$1$2'), ok = /^\d{1,4}$/.test(s) && +s > 0;
    let hit = false;
    for (const c of document.querySelectorAll('.cost')) { const fit = ok && +c.dataset.won <= +s * 10000; c.querySelector('.fit').hidden = !fit; hit = hit || fit; }
    input.setAttribute('aria-invalid', String(!!s && !ok));
    msg.textContent = !s ? '' : !ok ? '1~9,999 사이 숫자만 넣어 주세요.' : hit ? '아래 경비는 내 예산 이하예요.' : '아래 경비는 내 예산보다 많아요.';
  });
})();
