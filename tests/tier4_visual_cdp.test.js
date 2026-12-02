// tests/tier4_visual_cdp.test.js
// Tier 4: Auditoria Visual e Ergonomica Mobile/Desktop via Headless Chrome/Edge CDP

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  ROOT_DIR,
  assertIsolationSupported,
  snapshotLiveDb,
  assertLiveDbUnchanged,
  startTestServer,
  createCookieClient
} = require('./helpers/test_env');
const { launchBrowser } = require('./helpers/cdp_client');

const VIEWPORTS = [
  { name: 'mobile-375', w: 375, h: 812, mobile: true },
  { name: 'mobile-390', w: 390, h: 844, mobile: true },
  { name: 'desktop-1280', w: 1280, h: 800, mobile: false },
  { name: 'desktop-1440', w: 1440, h: 900, mobile: false }
];

// Funcao executada dentro do browser via CDP Runtime.evaluate
function browserAuditScreen(opts) {
  const { screenName, vw, vh, isMobile, allowHorizontalScrollContainers = [] } = opts;
  const failures = [];

  const isVisible = (el) => {
    if (!el || !el.isConnected) return false;
    const st = getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) === 0) {
      return false;
    }
    const r = el.getBoundingClientRect();
    return r.width > 0.5 && r.height > 0.5;
  };

  const hasDirectText = (el) => {
    for (const n of el.childNodes) {
      if (n.nodeType === 3 && n.textContent.trim().length > 0) return true;
    }
    return false;
  };

  const describeEl = (el) => {
    if (!el) return 'null';
    const id = el.id ? `#${el.id}` : '';
    const cls = typeof el.className === 'string' && el.className.trim()
      ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.')
      : '';
    const txt = (el.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 35);
    return `<${el.tagName.toLowerCase()}${id}${cls}>${txt ? `("${txt}")` : ''}`;
  };

  // 1. Viewport e Overflow Horizontal
  if (window.innerWidth !== vw) {
    failures.push(`[${screenName}] window.innerWidth=${window.innerWidth} != esperado ${vw}`);
  }
  const docScrollW = document.documentElement.scrollWidth;
  if (docScrollW > window.innerWidth + 1) {
    failures.push(`[${screenName}] overflowX detectado: scrollWidth=${docScrollW} > innerWidth=${window.innerWidth}`);
  }

  // 2. Zero Emojis no DOM renderizado
  const bodyText = document.body.innerText || '';
  const emojiMatches = bodyText.match(/\p{Extended_Pictographic}/gu);
  if (emojiMatches && emojiMatches.length > 0) {
    failures.push(`[${screenName}] Emojis encontrados no DOM: ${emojiMatches.slice(0, 5).join(' ')}`);
  }

  // 3. Limites da tela (clipping/estouro lateral)
  const isInsideAllowedHScroll = (el) => {
    let cur = el.parentElement;
    while (cur && cur !== document.body) {
      const st = getComputedStyle(cur);
      if ((st.overflowX === 'auto' || st.overflowX === 'scroll') && cur.scrollWidth > cur.clientWidth + 2) {
        if (allowHorizontalScrollContainers.some((sel) => cur.matches(sel))) {
          return true;
        }
      }
      cur = cur.parentElement;
    }
    return false;
  };

  const allEls = Array.from(document.querySelectorAll('body *'));
  for (const el of allEls) {
    if (!isVisible(el)) continue;
    const tag = el.tagName.toLowerCase();
    if (tag === 'option' || tag === 'datalist' || tag === 'svg' || el.closest('svg')) continue;

    const r = el.getBoundingClientRect();
    if (!isInsideAllowedHScroll(el)) {
      if (r.left < -2 || r.right > vw + 2) {
        failures.push(`[${screenName}] Elemento fora dos limites horizontais (${Math.round(r.left)}..${Math.round(r.right)} vs 0..${vw}): ${describeEl(el)}`);
        if (failures.length > 40) break;
      }
    }
  }

  // 4. Truncamento de texto em controles e titulos
  const clipTargets = document.querySelectorAll('button, .kpi-title, .kpi-pill, .module-tab, .tab-item, h1, h2, h3, .badge');
  for (const el of clipTargets) {
    if (!isVisible(el)) continue;
    if (el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflowX !== 'visible') {
      failures.push(`[${screenName}] Texto cortado (scrollWidth=${el.scrollWidth} > clientWidth=${el.clientWidth}): ${describeEl(el)}`);
    }
  }

  // 5. Sobreposicao entre irmaos em grupos criticos
  const siblingGroups = document.querySelectorAll('.kpi-header, .topbar-actions, .module-nav, .modal-head, .modal-actions, .btn-row');
  for (const grp of siblingGroups) {
    if (!isVisible(grp)) continue;
    const kids = Array.from(grp.children).filter(isVisible);
    for (let i = 0; i < kids.length; i++) {
      for (let j = i + 1; j < kids.length; j++) {
        const a = kids[i].getBoundingClientRect();
        const b = kids[j].getBoundingClientRect();
        const overlapW = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const overlapH = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (overlapW > 2 && overlapH > 2) {
          failures.push(`[${screenName}] Sobreposicao entre irmaos em ${describeEl(grp)}: ${describeEl(kids[i])} vs ${describeEl(kids[j])}`);
        }
      }
    }
  }

  // 6. Regras Mobile (touch targets >= 44px e fonte >= 12px)
  if (isMobile) {
    const interactive = document.querySelectorAll('button, a[href], input:not([type="hidden"]), select, textarea, [role="button"]');
    for (const el of interactive) {
      if (!isVisible(el)) continue;
      let target = el;
      if (el.tagName === 'INPUT' && el.type === 'checkbox') {
        const lbl = el.closest('label');
        if (lbl && isVisible(lbl)) {
          target = lbl;
        }
      }
      const r = target.getBoundingClientRect();
      if (r.height < 43.5 || r.width < 43.5) {
        failures.push(`[${screenName}] Alvo de toque < 44px (${Math.round(r.width)}x${Math.round(r.height)}): ${describeEl(target)}`);
      }
    }

    for (const el of allEls) {
      if (!isVisible(el)) continue;
      if (el.closest('svg')) continue;
      if (!hasDirectText(el)) continue;
      const fs = parseFloat(getComputedStyle(el).fontSize);
      if (fs < 11.9) {
        failures.push(`[${screenName}] Fonte mobile < 12px (${fs.toFixed(1)}px): ${describeEl(el)}`);
      }
    }
  }

  // 7. Contraste WCAG AA (Porter-Duff alpha-over + fallback de gradiente)
  function parseColor(str) {
    if (!str) return null;
    const m = str.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
    if (!m) return null;
    return { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] };
  }
  function blendOver(fg, bg) {
    const a = fg.a;
    return {
      r: Math.round(fg.r * a + bg.r * (1 - a)),
      g: Math.round(fg.g * a + bg.g * (1 - a)),
      b: Math.round(fg.b * a + bg.b * (1 - a)),
      a: 1
    };
  }
  function getEffectiveBg(el) {
    const chain = [];
    for (let cur = el; cur; cur = cur.parentElement) chain.push(cur);
    chain.reverse();
    let bg = { r: 255, g: 255, b: 255, a: 1 };
    for (const node of chain) {
      const st = getComputedStyle(node);
      const c = parseColor(st.backgroundColor);
      if (c && c.a > 0) {
        bg = blendOver(c, bg);
      } else if (st.backgroundImage && st.backgroundImage.includes('gradient')) {
        const gm = st.backgroundImage.match(/rgba?\([^)]+\)/);
        if (gm) {
          const gc = parseColor(gm[0]);
          if (gc && gc.a > 0) bg = blendOver(gc, bg);
        }
      }
    }
    return bg;
  }
  function relLum({ r, g, b }) {
    const f = (v) => {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  }
  function contrastRatio(c1, c2) {
    const l1 = relLum(c1);
    const l2 = relLum(c2);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  }

  for (const el of allEls) {
    if (!isVisible(el)) continue;
    if (el.closest('svg')) continue;
    if (!hasDirectText(el)) continue;
    if (el.disabled) continue;

    const st = getComputedStyle(el);
    const fgRaw = parseColor(st.color);
    if (!fgRaw || fgRaw.a === 0) continue;

    const bg = getEffectiveBg(el);
    const fg = blendOver(fgRaw, bg);
    const ratio = contrastRatio(fg, bg);
    const fs = parseFloat(st.fontSize);
    const fw = parseInt(st.fontWeight, 10) || 400;
    const isLarge = fs >= 24 || (fs >= 18.66 && fw >= 700);
    const minRatio = isLarge ? 3.0 : 4.5;

    if (ratio < minRatio) {
      failures.push(
        `[${screenName}] Contraste WCAG AA insuficiente (${ratio.toFixed(2)}:1 < ${minRatio}:1, fg=${st.color}, bg=rgb(${bg.r},${bg.g},${bg.b})): ${describeEl(el)}`
      );
      if (failures.length > 60) break;
    }
  }

  return failures;
}

describe('Tier 4: Auditoria Visual CDP Mobile e Preservação Desktop', () => {
  let srv;
  let browser;
  let liveSnapshot;
  const userCreds = {
    username: 'clube.visual',
    password: 'SenhaVisual2026',
    nome_completo: 'Mariana Oliveira Santos',
    clube: 'Clube Pioneiros do Sul',
    unidade: 'Unidade Estrela',
    cargo: 'Desbravador'
  };

  before(async () => {
    assertIsolationSupported();
    liveSnapshot = snapshotLiveDb();
    srv = await startTestServer({ noTunnel: true });

    // Semear conta realista: 80 faixa (70 SGC + 10 sem SGC), 5 metas, 6 classes investidas + 1 em andamento
    const api = createCookieClient(srv.baseUrl);
    const regRes = await api.post('/api/auth/registrar', userCreds);
    assert.equal(regRes.status, 201, `Registro seed falhou: ${JSON.stringify(regRes.json)}`);

    const catRes = await api.get('/api/catalogo');
    assert.equal(catRes.status, 200);
    const catalog = catRes.json.dados;
    assert.ok(catalog.length >= 85, `Catalogo esperado >= 85 itens, obteve ${catalog.length}`);

    const faixa70 = catalog.slice(0, 70).map((x) => x.id);
    const faixa10 = catalog.slice(70, 80).map((x) => x.id);
    const metas5 = catalog.slice(80, 85).map((x) => x.id);

    const r1 = await api.post('/api/especialidades/lote', {
      catalogo_ids: faixa70,
      tipo: 'faixa',
      no_sgc: true,
      instrutor: 'Instr. Paulo'
    });
    assert.equal(r1.status, 201);

    const r2 = await api.post('/api/especialidades/lote', {
      catalogo_ids: faixa10,
      tipo: 'faixa',
      no_sgc: false,
      instrutor: 'Instr. Maria'
    });
    assert.equal(r2.status, 201);

    const r3 = await api.post('/api/especialidades/lote', {
      catalogo_ids: metas5,
      tipo: 'meta',
      no_sgc: false
    });
    assert.equal(r3.status, 201);

    const clsRes = await api.get('/api/classes');
    assert.equal(clsRes.status, 200);
    const classesList = clsRes.json.dados;
    assert.equal(classesList.length, 7);

    for (let i = 0; i < 6; i++) {
      const c = classesList[i];
      const loteCls = await api.post(`/api/classes/${c.id}/lote`, {
        marcar_requisitos: true,
        concluido: true,
        investido_regular: true,
        data_investidura_regular: '2024-06-15',
        investido_avancada: true,
        data_investidura_avancada: '2024-11-20',
        instrutor_avaliador: 'Dir. Roberto'
      });
      assert.equal(loteCls.status, 200);
    }

    // Marcar 2 requisitos na 7a classe (LIDER)
    const liderDet = await api.get(`/api/classes/${classesList[6].codigo}`);
    assert.equal(liderDet.status, 200);
    const liderFirstReq = liderDet.json.dados.secoes[0].itens[0];
    await api.post(`/api/classes/requisitos/${liderFirstReq.id}`, {
      concluido: true,
      assinatura: 'Cons. Pedro'
    });

    const statsRes = await api.get('/api/estatisticas');
    assert.equal(statsRes.json.dados.total_faixa, 80);
    assert.equal(statsRes.json.dados.homologadas_sgc, 70);
    assert.equal(statsRes.json.dados.pendentes_sgc, 10);
    assert.equal(statsRes.json.dados.metas_ativas, 5);
    assert.equal(statsRes.json.dados.classes_investidas, 6);

    browser = await launchBrowser();
  });

  after(async () => {
    try {
      if (browser) await browser.close();
    } finally {
      if (srv) await srv.cleanup();
      assertLiveDbUnchanged(liveSnapshot);
    }
  });

  async function runAudit(screenName, vp, allowHScroll = []) {
    const failures = await browser.eval(browserAuditScreen, {
      screenName: `${vp.name}/${screenName}`,
      vw: vp.w,
      vh: vp.h,
      isMobile: vp.mobile,
      allowHorizontalScrollContainers: allowHScroll
    });
    assert.deepEqual(failures, [], `Falhas visuais em ${vp.name}/${screenName}:\n${failures.join('\n')}`);
  }

  it('Auditoria estatica de zero emojis e paridade byte-a-byte entre index.html e PAINEL_VISUAL.html', () => {
    const idxBuf = fs.readFileSync(path.join(ROOT_DIR, 'index.html'));
    const painelBuf = fs.readFileSync(path.join(ROOT_DIR, 'PAINEL_VISUAL.html'));
    assert.equal(
      Buffer.compare(idxBuf, painelBuf),
      0,
      'PAINEL_VISUAL.html deve ser identico byte-a-byte a index.html'
    );

    const filesToCheck = [
      path.join(ROOT_DIR, 'index.html'),
      path.join(ROOT_DIR, 'PAINEL_VISUAL.html'),
      path.join(ROOT_DIR, 'servidor.js'),
      path.join(ROOT_DIR, '01_PLANILHAS_E_CONTROLE', 'PLANILHA_ESPECIALIDADES.html'),
      path.join(ROOT_DIR, '03_SECRETARIA_E_SGC', 'REQUERIMENTO_SECRETARIA_SGC.html'),
      ...fs.readdirSync(path.join(ROOT_DIR, 'database'))
        .filter((f) => f.endsWith('.js'))
        .map((f) => path.join(ROOT_DIR, 'database', f))
    ];

    for (const f of filesToCheck) {
      const txt = fs.readFileSync(f, 'utf8');
      const matches = txt.match(/\p{Extended_Pictographic}/gu);
      assert.equal(
        matches,
        null,
        `Emojis encontrados em ${path.relative(ROOT_DIR, f)}: ${matches ? matches.slice(0, 10).join(' ') : ''}`
      );
    }
  });

  it('Auditoria CDP nas telas de autenticacao (auth-login e auth-reg) nos 4 viewports', async () => {
    for (const vp of VIEWPORTS) {
      await browser.setViewport(vp.w, vp.h, vp.mobile);
      await browser.goto(srv.baseUrl, { waitSelector: '#authScreen:not(.hidden)' });
      await browser.click('#tabBtnLogin');
      await browser.waitForSelector('#formLogin:not(.hidden)');

      const loginPlaceholder = await browser.eval(() => document.getElementById('loginUsername').getAttribute('placeholder') || '');
      assert.equal(/milton/i.test(loginPlaceholder), false, `Placeholder de login nao deve expor '(ex: milton)': ${loginPlaceholder}`);

      await runAudit('auth-login', vp);

      await browser.click('#tabBtnRegistro');
      await browser.waitForSelector('#formRegistro:not(.hidden)');
      await runAudit('auth-reg', vp);
    }
  });

  it('Login via UI usa exclusivamente cookie HttpOnly (dvb_session) sem localStorage e audita todas as telas autenticadas nos 4 viewports', async () => {
    await browser.setViewport(375, 812, true);
    await browser.loginViaUI(srv.baseUrl, userCreds.username, userCreds.password);

    // Verificar seguranca do cookie HttpOnly e ausencia de token em localStorage
    const cookies = await browser.getCookies([srv.baseUrl]);
    const sessionCookie = cookies.find((c) => c.name === 'dvb_session');
    assert.ok(sessionCookie, 'Cookie HttpOnly dvb_session deve estar presente apos login');
    assert.equal(sessionCookie.httpOnly, true, 'dvb_session deve ter flag httpOnly=true');
    assert.equal(sessionCookie.sameSite, 'Lax', 'dvb_session deve ter SameSite=Lax');
    assert.equal(sessionCookie.path, '/', 'dvb_session deve ter path=/');

    const lsToken = await browser.eval(() => localStorage.getItem('dvb_auth_token'));
    assert.equal(lsToken, null, 'localStorage.getItem("dvb_auth_token") deve ser null (M3 F14)');

    for (const vp of VIEWPORTS) {
      await browser.setViewport(vp.w, vp.h, vp.mobile);
      await browser.goto(srv.baseUrl, { waitSelector: '#appShell:not(.hidden)' });

      // 1. #viewEspecialidades (faixa + metas)
      await browser.click('#navModEspecialidades');
      await browser.waitForSelector('#viewEspecialidades:not(.hidden)');
      await browser.waitFor(() => document.querySelectorAll('#specialtiesTableBody tr').length === 80, 8000);
      await runAudit('especialidades-faixa', vp);

      if (!vp.mobile) {
        // Verificar preservacao exata do layout desktop
        const desktopMetrics = await browser.eval(() => {
          const kpis = Array.from(document.querySelectorAll('.kpi-grid .kpi-card'));
          const kpiTops = kpis.map((k) => Math.round(k.getBoundingClientRect().top));
          const tabs = Array.from(document.querySelectorAll('.module-nav .module-tab'));
          const tabTops = tabs.map((t) => Math.round(t.getBoundingClientRect().top));
          const tblWrap = document.querySelector('#viewEspecialidades .table-responsive');
          const thead = document.querySelector('#viewEspecialidades thead');
          const tr = document.querySelector('#specialtiesTableBody tr');
          return {
            kpiCount: kpis.length,
            kpiTopSpread: Math.max(...kpiTops) - Math.min(...kpiTops),
            tabCount: tabs.length,
            tabTopSpread: Math.max(...tabTops) - Math.min(...tabTops),
            theadDisplay: getComputedStyle(thead).display,
            tableOverflowPx: tblWrap.scrollWidth - tblWrap.clientWidth,
            trOverflowPx: tr ? tr.scrollWidth - tr.clientWidth : 0
          };
        });
        assert.equal(desktopMetrics.kpiCount, 4);
        assert.ok(desktopMetrics.kpiTopSpread <= 2, `KPI cards devem estar em 1 linha no desktop (spread=${desktopMetrics.kpiTopSpread})`);
        assert.equal(desktopMetrics.tabCount, 4);
        assert.ok(desktopMetrics.tabTopSpread <= 2, `Nav tabs devem estar em 1 linha no desktop (spread=${desktopMetrics.tabTopSpread})`);
        assert.notEqual(desktopMetrics.theadDisplay, 'none', 'thead deve permanecer visivel no desktop');
        assert.equal(desktopMetrics.tableOverflowPx, 0, `Tabela desktop nao deve ter overflow (overflowPx=${desktopMetrics.tableOverflowPx})`);
      } else {
        // No mobile, .table-responsive deve usar layout em cartoes sem overflow horizontal
        const mobileTableOverflow = await browser.eval(() => {
          const wrap = document.querySelector('#viewEspecialidades .table-responsive');
          return wrap.scrollWidth - wrap.clientWidth;
        });
        assert.ok(mobileTableOverflow <= 1, `Tabela mobile deve estar em cards sem overflow horizontal (${mobileTableOverflow}px)`);
      }

      // Aba Metas
      await browser.click('#tab-metas');
      await browser.waitFor(() => document.querySelectorAll('#specialtiesTableBody tr').length === 5, 8000);
      await runAudit('especialidades-metas', vp);
      await browser.click('#tab-faixa');

      // 2. #viewLote + nao-obstrucao da .bulk-sticky-bar
      await browser.click('#navModLote');
      await browser.waitForSelector('#viewLote:not(.hidden)');
      await browser.waitFor(() => document.querySelectorAll('#catalogoAgrupadoContainer .catalog-check-card').length > 20, 8000);
      await browser.eval(() => window.scrollTo(0, 0));
      const stickyCheck = await browser.eval(() => {
        const sticky = document.querySelector('#viewLote .bulk-sticky-bar');
        const search = document.querySelector('#catSearchInput');
        const header = document.querySelector('#viewLote .section-card');
        const sr = sticky.getBoundingClientRect();
        const st = getComputedStyle(sticky);
        const overlaps = (a, b) => !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top);
        return {
          position: st.position,
          height: sr.height,
          overlapsSearch: overlaps(sr, search.getBoundingClientRect()),
          overlapsHeader: overlaps(sr, header.getBoundingClientRect())
        };
      });
      if (vp.mobile) {
        assert.ok(
          stickyCheck.position === 'static' || stickyCheck.height <= 80,
          `[${vp.name}] .bulk-sticky-bar muito alta (${stickyCheck.height}px) em position=${stickyCheck.position}`
        );
      }
      assert.equal(stickyCheck.overlapsSearch, false, `[${vp.name}] .bulk-sticky-bar sobrepoe #catSearchInput`);
      assert.equal(stickyCheck.overlapsHeader, false, `[${vp.name}] .bulk-sticky-bar sobrepoe cabecalho de #viewLote`);
      await runAudit('lote', vp);

      // 3. #viewClasses
      await browser.click('#navModClasses');
      await browser.waitForSelector('#viewClasses:not(.hidden)');
      await browser.waitFor(() => document.querySelectorAll('#classesSelectorGrid .class-pill-card').length === 7, 8000);
      await browser.waitFor(() => document.querySelectorAll('#classeDetalheContainer .req-row').length > 0, 8000);
      await runAudit('classes', vp, ['.classes-selector-grid']);

      // 4. #viewCartao
      await browser.click('#navModCartao');
      await browser.waitForSelector('#viewCartao:not(.hidden)');
      await browser.waitFor(() => document.querySelectorAll('#cartaoVirtualRender .vc-esp-item').length === 80, 8000);
      await runAudit('cartao', vp);

      // 5. Modais (375x812 & 1280x800) e Toast (375x812)
      if (vp.w === 375 || vp.w === 1280) {
        await browser.click('#navModEspecialidades');
        await browser.waitForSelector('#viewEspecialidades:not(.hidden)');
        await browser.click('button[onclick="abrirModalCadastro()"]');
        await browser.waitForSelector('#modalEspecialidade');
        const modalEspBounds = await browser.eval((vh, vw) => {
          const win = document.querySelector('#modalEspecialidade .modal-window').getBoundingClientRect();
          const act = document.querySelector('#modalEspecialidade .modal-actions').getBoundingClientRect();
          return {
            top: win.top,
            bottom: win.bottom,
            left: win.left,
            right: win.right,
            actionsBottom: act.bottom,
            vh,
            vw
          };
        }, vp.h, vp.w);
        assert.ok(modalEspBounds.top >= -1 && modalEspBounds.bottom <= vp.h + 1, `Modal Especialidade excede altura (${modalEspBounds.top}..${modalEspBounds.bottom} vs ${vp.h})`);
        assert.ok(modalEspBounds.left >= -1 && modalEspBounds.right <= vp.w + 1, `Modal Especialidade excede largura (${modalEspBounds.left}..${modalEspBounds.right} vs ${vp.w})`);
        assert.ok(modalEspBounds.actionsBottom <= vp.h + 1, `Botoes de acao fora da viewport (${modalEspBounds.actionsBottom} > ${vp.h})`);
        await runAudit('modal-esp', vp);
        await browser.click('#modalEspecialidade .btn-close-modal');

        await browser.click('.topbar-actions button[onclick="abrirModalPerfil()"]');
        await browser.waitForSelector('#modalPerfil');
        const modalPerfBounds = await browser.eval((vh, vw) => {
          const win = document.querySelector('#modalPerfil .modal-window').getBoundingClientRect();
          return { top: win.top, bottom: win.bottom, left: win.left, right: win.right, vh, vw };
        }, vp.h, vp.w);
        assert.ok(modalPerfBounds.top >= -1 && modalPerfBounds.bottom <= vp.h + 1, `Modal Perfil excede altura (${modalPerfBounds.top}..${modalPerfBounds.bottom} vs ${vp.h})`);
        assert.ok(modalPerfBounds.left >= -1 && modalPerfBounds.right <= vp.w + 1, `Modal Perfil excede largura (${modalPerfBounds.left}..${modalPerfBounds.right} vs ${vp.w})`);
        await runAudit('modal-perfil', vp);

        if (vp.w === 375) {
          // Salvar perfil para disparar toast e auditar toast no mobile
          await browser.click('#formPerfil button[type="submit"]');
          await browser.waitForSelector('#toastContainer');
          await runAudit('toast-mobile', vp);
        } else {
          await browser.click('#modalPerfil .btn-close-modal');
        }
      }
    }
  });

  it('Auditoria CDP nas paginas auxiliares (/qrcode, /planilha, /requerimento) nos 4 viewports', async () => {
    // Primeiro valida que usuario nao-proprietario (clube.visual) recebe 403 nos documentos pessoais /planilha e /requerimento
    await browser.setViewport(375, 812, true);
    const nonOwnerCheck = await browser.eval(async () => {
      const s = await fetch('/api/auth/sessao').then((r) => r.json());
      if (!s.autenticado) return { autenticado: false };
      const p = await fetch('/planilha');
      const req = await fetch('/requerimento');
      return { autenticado: true, username: s.usuario?.username, planilhaStatus: p.status, reqStatus: req.status };
    });
    if (nonOwnerCheck.autenticado && nonOwnerCheck.username !== 'milton') {
      assert.equal(nonOwnerCheck.planilhaStatus, 403, 'Usuario nao-proprietario deve receber 403 em /planilha');
      assert.equal(nonOwnerCheck.reqStatus, 403, 'Usuario nao-proprietario deve receber 403 em /requerimento');
      await browser.eval(() => fetch('/api/auth/logout', { method: 'POST' }));
    }

    // Autentica como conta proprietaria 'milton' para auditar visualmente /planilha e /requerimento
    await browser.loginViaUI(srv.baseUrl, 'milton', '123456');

    for (const vp of VIEWPORTS) {
      await browser.setViewport(vp.w, vp.h, vp.mobile);

      // /qrcode
      await browser.goto(`${srv.baseUrl}/qrcode`, { waitSelector: '#qrBox' });
      await browser.waitFor(() => {
        const svg = document.querySelector('#qrBox svg');
        const urlTxt = (document.getElementById('urlBox')?.innerText || '').trim();
        return Boolean(svg) && urlTxt.startsWith('http://');
      }, 6000);

      const qrCheck = await browser.eval(() => ({
        hasSvg: Boolean(document.querySelector('#qrBox svg')),
        hasExternalImg: Boolean(document.querySelector('#qrBox img[src*="qrserver"]')),
        urlText: (document.getElementById('urlBox')?.innerText || '').trim(),
        qrHtml: document.getElementById('qrBox')?.innerHTML || ''
      }));
      assert.equal(qrCheck.hasSvg, true, `[${vp.name}] /qrcode deve renderizar <svg> offline em #qrBox`);
      assert.equal(qrCheck.hasExternalImg, false, `[${vp.name}] /qrcode nao deve usar api.qrserver.com`);
      assert.match(qrCheck.urlText, /^http:\/\//, `[${vp.name}] /qrcode deve fazer fallback para URL local com --no-tunnel`);
      assert.equal(/Gerando link seguro/i.test(qrCheck.qrHtml), false, `[${vp.name}] /qrcode nao deve ficar travado em Gerando link seguro`);
      await runAudit('qrcode', vp);

      // /planilha
      await browser.goto(`${srv.baseUrl}/planilha`, { waitSelector: '.sheet-wrapper' });
      const planilhaMeta = await browser.eval(() => ({
        hasVp: Boolean(document.querySelector('meta[name="viewport"]')),
        csvHref: document.getElementById('btnCsvDownload')?.getAttribute('href') || ''
      }));
      assert.equal(planilhaMeta.hasVp, true, `/planilha deve possuir <meta name="viewport">`);
      assert.equal(planilhaMeta.csvHref, '/api/exportar/csv', `/planilha servido via HTTP deve apontar botao CSV para /api/exportar/csv`);
      await runAudit('planilha', vp, ['.table-responsive']);

      // /requerimento
      await browser.goto(`${srv.baseUrl}/requerimento`, { waitSelector: '.sheet' });
      const hasReqVp = await browser.eval(() => Boolean(document.querySelector('meta[name="viewport"]')));
      assert.equal(hasReqVp, true, `/requerimento deve possuir <meta name="viewport">`);
      await runAudit('requerimento', vp, ['.table-responsive']);
    }
  });
});
