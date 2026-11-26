/* Controle simples de navegação para o Projeto Sentinela (uso acadêmico). */
(function () {
  const CHAVE = 'sentinela_usuario';
  const PAGINAS = [
    ['admin2.html', 'Dashboard'],
    ['atendimento.html', 'Atendimento'],
    ['triagem.html', 'Triagem'],
    ['medico.html', 'Painel médico'],
    ['medicacoes.html', 'Medicações'],
    ['almoxarifado.html', 'Almoxarifado'],
    ['alta.html', 'Altas'],
    ['tv.html', 'TV']
  ];

  function obterUsuario() {
    try { return JSON.parse(localStorage.getItem(CHAVE) || 'null'); }
    catch (_) { return null; }
  }

  function sairSistema() {
    localStorage.removeItem(CHAVE);
    sessionStorage.clear();
    window.location.replace('index.html');
  }
  window.sairSistema = sairSistema;

  document.addEventListener('DOMContentLoaded', function () {
    const usuario = obterUsuario();
    if (!usuario || !usuario.usuario) {
      window.location.replace('index.html');
      return;
    }

    const nome = document.getElementById('nomeAdmin');
    if (nome) nome.textContent = usuario.nome || usuario.usuario;

    const nav = document.createElement('nav');
    nav.id = 'sentinela-global-nav';
    nav.setAttribute('aria-label', 'Navegação entre setores');
    nav.innerHTML = PAGINAS.map(([url, label]) => {
      const atual = location.pathname.endsWith('/' + url) || location.pathname === url;
      return `<a href="${url}"${atual ? ' aria-current="page"' : ''}>${label}</a>`;
    }).join('') + '<button type="button" id="sentinela-sair">Sair</button>';

    Object.assign(nav.style, {
      position: 'fixed', bottom: '12px', left: '50%', transform: 'translateX(-50%)',
      zIndex: '9999', display: 'flex', flexWrap: 'wrap', justifyContent: 'center',
      alignItems: 'center', gap: '6px', width: 'min(96vw, 1100px)', padding: '9px',
      borderRadius: '14px', background: 'rgba(13, 29, 48, .96)',
      border: '1px solid rgba(255,255,255,.16)', boxShadow: '0 8px 28px rgba(0,0,0,.25)'
    });
    nav.querySelectorAll('a, button').forEach(el => Object.assign(el.style, {
      color: '#fff', background: el.tagName === 'BUTTON' ? '#8d6540' : 'rgba(255,255,255,.09)',
      border: '0', borderRadius: '8px', padding: '8px 11px', fontSize: '12px',
      fontWeight: '600', textDecoration: 'none', cursor: 'pointer'
    }));
    nav.querySelectorAll('a[aria-current="page"]').forEach(el => { el.style.background = '#287d83'; });
    nav.querySelector('#sentinela-sair').addEventListener('click', sairSistema);
    document.body.appendChild(nav);
    document.body.style.paddingBottom = '90px';
  });
})();
