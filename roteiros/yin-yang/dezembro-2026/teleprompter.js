(() => {
  const data = window.NORTHE_SCRIPT_DATA;
  if (!data || !Array.isArray(data.scripts)) return;

  const byId = (id) => data.scripts.find((item) => item.id === id);

  async function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return;
    }

    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    document.execCommand('copy');
    area.remove();
  }

  function enhancePanel() {
    const panel = document.querySelector('[data-panel-for]');
    if (!panel || panel.querySelector('.copy-teleprompter')) return;

    const script = byId(panel.dataset.panelFor);
    if (!script) return;

    const scriptBox = panel.querySelector('.script');
    if (!scriptBox) return;

    const wrap = document.createElement('div');
    wrap.innerHTML = `
      <button type="button" class="copy-teleprompter">⧉ Copiar para teleprompter</button>
      <span class="copy-note">Copia apenas o texto falado</span>
    `;

    const button = wrap.querySelector('.copy-teleprompter');

    button.addEventListener('click', async () => {
      const original = button.textContent;
      try {
        await copyText(script.teleprompter || script.text || '');
        button.textContent = '✓ Copiado para teleprompter';
        button.classList.add('copied');
        setTimeout(() => {
          button.textContent = original;
          button.classList.remove('copied');
        }, 1800);
      } catch (error) {
        button.textContent = 'Não foi possível copiar';
        setTimeout(() => {
          button.textContent = original;
        }, 1800);
      }
    });

    scriptBox.insertAdjacentElement('afterend', wrap);
  }

  const observer = new MutationObserver(enhancePanel);
  observer.observe(document.body, { childList: true, subtree: true });
  enhancePanel();
})();