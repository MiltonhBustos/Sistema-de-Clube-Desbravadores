// tests/tier4_club_workflow.test.js
// Tier 4: Fluxo Real Completo do Clube de Desbravadores via Browser CDP + API + Restart Persistence

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');

const {
  assertIsolationSupported,
  snapshotLiveDb,
  assertLiveDbUnchanged,
  startTestServer,
  createCookieClient
} = require('./helpers/test_env');
const { launchBrowser } = require('./helpers/cdp_client');

describe('Tier 4: Fluxo Real Completo do Clube (Browser CDP + Isolamento + Restart)', () => {
  let srv;
  let browser;
  let liveSnapshot;

  before(async () => {
    assertIsolationSupported();
    liveSnapshot = snapshotLiveDb();
    srv = await startTestServer({ noTunnel: true });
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

  it('Executa ciclo completo do desbravador no navegador, valida isolamento, CSV e persistencia apos reinicio', async () => {
    await browser.setViewport(1280, 800, false);

    // -----------------------------------------------------------------------
    // 1. Registro via UI e verificacao de Cookie HttpOnly sem localStorage
    // -----------------------------------------------------------------------
    await browser.registerViaUI(srv.baseUrl, {
      nome: 'Ana Beatriz Lima',
      username: 'ana.lima',
      nascimento: '2011-04-12',
      clube: 'Clube Guardioes',
      unidade: 'Unidade Aguia',
      cargo: 'Desbravador',
      password: 'SenhaForte2026'
    });

    const headerName = await browser.eval(() => document.getElementById('headerUserName').innerText.trim());
    assert.equal(headerName, 'Ana Beatriz Lima');

    const cookies = await browser.getCookies([srv.baseUrl]);
    const sessionCookie = cookies.find((c) => c.name === 'dvb_session');
    assert.ok(sessionCookie, 'Cookie dvb_session deve ser definido apos cadastro na UI');
    assert.equal(sessionCookie.httpOnly, true, 'dvb_session deve ser HttpOnly');

    const lsToken = await browser.eval(() => localStorage.getItem('dvb_auth_token'));
    assert.equal(lsToken, null, 'localStorage nao deve armazenar dvb_auth_token');

    // -----------------------------------------------------------------------
    // 2. Cadastro em lote por Areas e Divisoes (79 faixa + 5 metas separadas)
    // -----------------------------------------------------------------------
    await browser.click('#navModLote');
    await browser.waitForSelector('#viewLote:not(.hidden)');
    await browser.waitFor(() => document.querySelectorAll('#catalogoAgrupadoContainer .catalog-check-card').length > 50, 8000);

    // Selecionar itens em multiplas areas evitando CS-031..CS-034 e CS-043 (reservados para metas)
    const areasBatch = [
      'Atividades Agrícolas',
      'Atividades Recreativas',
      'Ensinos Bíblicos',
      'Ciência e Saúde',
      'ADRA'
    ];

    let selectedTotal = 0;
    for (const areaName of areasBatch) {
      if (selectedTotal >= 70) break;
      await browser.select('#catAreaSelect', areaName);
      await browser.waitFor(() => document.querySelectorAll('#catalogoAgrupadoContainer .catalog-check-card').length > 0, 5000);

      const clickedHere = await browser.eval((limit) => {
        const reserved = new Set(['CS-031', 'CS-032', 'CS-033', 'CS-034', 'CS-043']);
        const cards = Array.from(document.querySelectorAll('#catalogoAgrupadoContainer label.catalog-check-card'));
        let count = 0;
        for (const card of cards) {
          if (count >= limit) break;
          const code = (card.querySelector('code')?.innerText || '').trim();
          if (reserved.has(code)) continue;
          const cb = card.querySelector('input[type="checkbox"]');
          if (cb && !cb.disabled && !cb.checked) {
            card.click();
            count++;
          }
        }
        return parseInt(document.getElementById('bulkSelectedCount').innerText, 10);
      }, 70 - selectedTotal);

      selectedTotal = clickedHere;
    }

    // Completar ate 79 itens filtrando Estudo da Natureza -> Zoologia e Vida Marinha
    // e mantendo #catDivisaoSelect selecionado para validar preservacao apos salvar (M3 F14)
    await browser.select('#catAreaSelect', 'Estudo da Natureza');
    await browser.waitFor(() => {
      const opts = Array.from(document.querySelectorAll('#catDivisaoSelect option')).map((o) => o.value);
      return opts.includes('Zoologia e Vida Marinha');
    }, 5000);
    await browser.select('#catDivisaoSelect', 'Zoologia e Vida Marinha');
    await browser.waitFor(() => document.querySelectorAll('#catalogoAgrupadoContainer .catalog-check-card').length > 0, 5000);

    selectedTotal = await browser.eval((target) => {
      const cards = Array.from(document.querySelectorAll('#catalogoAgrupadoContainer label.catalog-check-card'));
      let current = parseInt(document.getElementById('bulkSelectedCount').innerText, 10);
      for (const card of cards) {
        if (current >= target) break;
        const cb = card.querySelector('input[type="checkbox"]');
        if (cb && !cb.disabled && !cb.checked) {
          card.click();
          current = parseInt(document.getElementById('bulkSelectedCount').innerText, 10);
        }
      }
      return current;
    }, 79);

    if (selectedTotal < 79) {
      // Caso Zoologia tenha menos que o restante, volta para todas as divisoes da area
      await browser.select('#catDivisaoSelect', 'all');
      selectedTotal = await browser.eval((target) => {
        const cards = Array.from(document.querySelectorAll('#catalogoAgrupadoContainer label.catalog-check-card'));
        let current = parseInt(document.getElementById('bulkSelectedCount').innerText, 10);
        for (const card of cards) {
          if (current >= target) break;
          const cb = card.querySelector('input[type="checkbox"]');
          if (cb && !cb.disabled && !cb.checked) {
            card.click();
            current = parseInt(document.getElementById('bulkSelectedCount').innerText, 10);
          }
        }
        return current;
      }, 79);
      await browser.select('#catDivisaoSelect', 'Zoologia e Vida Marinha');
    }

    assert.equal(selectedTotal, 79, `Esperado 79 itens selecionados no lote, obteve ${selectedTotal}`);

    await browser.select('#bulkTipoDestino', 'faixa');
    await browser.fill('#bulkInstrutor', 'Instr. Carlos');
    await browser.click('button[onclick="salvarEspecialidadesEmLote()"]');
    await browser.waitForSelector('#toastContainer');
    await browser.waitFor(() => {
      const countFaixa = document.getElementById('countFaixa')?.innerText.trim();
      const bulkSel = document.getElementById('bulkSelectedCount')?.innerText.trim();
      const ownedCount = document.querySelectorAll('#catalogoAgrupadoContainer label.catalog-check-card.owned').length;
      return countFaixa === '79' && bulkSel === '0' && ownedCount > 0;
    }, 8000);

    // Verificar preservacao de #catDivisaoSelect apos salvar lote (M3 F14)
    const preservedDiv = await browser.eval(() => document.getElementById('catDivisaoSelect').value);
    assert.equal(
      preservedDiv,
      'Zoologia e Vida Marinha',
      '#catDivisaoSelect deve preservar a divisao selecionada apos recarregar catalogo'
    );

    // Selecionar 5 metas futuras (CS-031..CS-034 + CS-043) e validar bloqueio de SGC em meta
    await browser.select('#catAreaSelect', 'Ciência e Saúde');
    await browser.waitFor(() => document.querySelectorAll('#catalogoAgrupadoContainer .catalog-check-card').length > 0, 5000);
    const metaCount = await browser.eval(() => {
      const wanted = new Set(['CS-031', 'CS-032', 'CS-033', 'CS-034', 'CS-043']);
      const cards = Array.from(document.querySelectorAll('#catalogoAgrupadoContainer label.catalog-check-card'));
      for (const card of cards) {
        const code = (card.querySelector('code')?.innerText || '').trim();
        if (wanted.has(code)) {
          const cb = card.querySelector('input[type="checkbox"]');
          if (cb && !cb.disabled && !cb.checked) card.click();
        }
      }
      return parseInt(document.getElementById('bulkSelectedCount').innerText, 10);
    });
    assert.equal(metaCount, 5, `Esperado 5 metas selecionadas (CS-031..034, CS-043), obteve ${metaCount}`);

    await browser.select('#bulkTipoDestino', 'meta');
    const bulkSgcState = await browser.eval(() => {
      const cb = document.getElementById('bulkSgcCheck');
      return { disabled: cb.disabled, checked: cb.checked };
    });
    assert.equal(bulkSgcState.disabled, true, '#bulkSgcCheck deve ficar desabilitado quando destino=meta');
    assert.equal(bulkSgcState.checked, false, '#bulkSgcCheck deve ficar desmarcado quando destino=meta');

    await browser.click('button[onclick="salvarEspecialidadesEmLote()"]');
    await browser.waitFor(() => {
      const countMetas = document.getElementById('countMetas')?.innerText.trim();
      const bulkSel = document.getElementById('bulkSelectedCount')?.innerText.trim();
      return countMetas === '5' && bulkSel === '0';
    }, 8000);

    // -----------------------------------------------------------------------
    // 3. Cadastro avulso + Isolamento do catalogo para outro usuario
    // -----------------------------------------------------------------------
    await browser.click('#navModEspecialidades');
    await browser.waitForSelector('#viewEspecialidades:not(.hidden)');
    await browser.click('button[onclick="abrirModalCadastro()"]');
    await browser.waitForSelector('#modalEspecialidade');

    // Validar bloqueio SGC quando #espTipo === 'meta' e reabilitacao ao voltar para 'faixa'
    await browser.select('#espTipo', 'meta');
    const modalSgcMeta = await browser.eval(() => {
      const cb = document.getElementById('espSGC');
      return { disabled: cb.disabled, checked: cb.checked };
    });
    assert.equal(modalSgcMeta.disabled, true, '#espSGC deve ficar desabilitado em tipo=meta');
    assert.equal(modalSgcMeta.checked, false, '#espSGC deve ficar desmarcado em tipo=meta');

    await browser.select('#espTipo', 'faixa');
    const areaEnId = await browser.eval(() => {
      const opt = Array.from(document.querySelectorAll('#espAreaId option')).find((o) =>
        o.textContent.includes('Estudo da Natureza')
      );
      return opt ? opt.value : '';
    });
    assert.ok(areaEnId, 'Area Estudo da Natureza deve existir em #espAreaId');

    await browser.fill('#espNome', 'Astronomia Observacional Clube');
    await browser.select('#espAreaId', areaEnId);
    await browser.fill('#espCodigo', 'EN-CUSTOM');
    await browser.select('#espDificuldade', 'Médio');
    await browser.fill('#espInstrutor', 'Instr. Carlos');
    await browser.eval(() => {
      document.getElementById('espSGC').checked = false;
    });
    await browser.click('#btnSalvarModal');

    await browser.waitFor(() => document.getElementById('countFaixa').innerText.trim() === '80', 8000);

    // Confirmar via segundo usuario HTTP que o catalogo compartilhado NAO foi poluido
    const bobApi = createCookieClient(srv.baseUrl);
    const bobReg = await bobApi.post('/api/auth/registrar', {
      nome_completo: 'Bob Teste',
      username: 'bob.teste',
      password: 'SenhaBob2026'
    });
    assert.equal(bobReg.status, 201);
    const bobCat = await bobApi.get('/api/catalogo');
    assert.equal(bobCat.status, 200);
    const leaked = bobCat.json.dados.find((c) => c.nome === 'Astronomia Observacional Clube');
    assert.equal(leaked, undefined, 'Especialidade avulsa de Ana NAO pode vazar no catalogo compartilhado de Bob');

    // -----------------------------------------------------------------------
    // 4. Homologacao SGC e separacao estrita 80 faixa + 5 metas (nunca 85)
    // -----------------------------------------------------------------------
    await browser.click('#tab-pendentes-sgc');
    await browser.waitFor(() => {
      return document.getElementById('specialtiesTableBody').innerText.includes('Astronomia Observacional Clube');
    }, 8000);

    await browser.eval(() => {
      const rows = Array.from(document.querySelectorAll('#specialtiesTableBody tr'));
      const row = rows.find((r) => r.innerText.includes('Astronomia Observacional Clube'));
      if (!row) throw new Error('Linha Astronomia Observacional Clube nao encontrada');
      const btn = Array.from(row.querySelectorAll('button.btn-row')).find((b) => /Homologar SGC/i.test(b.innerText));
      if (!btn) throw new Error('Botao Homologar SGC nao encontrado');
      btn.click();
    });

    await browser.waitFor(() => document.getElementById('countSGC').innerText.trim() === '80', 8000);

    const domTotals = await browser.eval(() => ({
      countFaixa: document.getElementById('countFaixa').innerText.trim(),
      tabCountFaixa: document.getElementById('tabCountFaixa').innerText.trim(),
      navBadgeFaixa: document.getElementById('navBadgeFaixa').innerText.trim(),
      countMetas: document.getElementById('countMetas').innerText.trim(),
      tabCountMetas: document.getElementById('tabCountMetas').innerText.trim(),
      countSGC: document.getElementById('countSGC').innerText.trim(),
      countPendentes: document.getElementById('countPendentes').innerText.trim()
    }));
    assert.deepEqual(domTotals, {
      countFaixa: '80',
      tabCountFaixa: '80',
      navBadgeFaixa: '80',
      countMetas: '5',
      tabCountMetas: '5',
      countSGC: '80',
      countPendentes: '0'
    });

    const apiStats = await browser.eval(async () => (await fetch('/api/estatisticas')).json());
    assert.equal(apiStats.dados.total_faixa, 80);
    assert.equal(apiStats.dados.metas_ativas, 5);
    assert.equal(apiStats.dados.homologadas_sgc + apiStats.dados.pendentes_sgc, 80);

    // -----------------------------------------------------------------------
    // 5. Classes, Requisitos e Investidura Regular + Avancada (AMIGO)
    // -----------------------------------------------------------------------
    await browser.click('#navModClasses');
    await browser.waitForSelector('#viewClasses:not(.hidden)');
    await browser.waitFor(() => document.querySelectorAll('#classesSelectorGrid .class-pill-card').length === 7, 8000);
    await browser.waitFor(() => document.querySelectorAll('#classeDetalheContainer .req-row').length > 0, 8000);

    // Marcar 1o requisito e assinar
    await browser.click('#classeDetalheContainer .req-row input[type="checkbox"]');
    await browser.waitFor(() => document.querySelector('#classeDetalheContainer .req-row.done') !== null, 5000);
    await browser.eval(() => {
      const inp = document.querySelector('#classeDetalheContainer .req-sign-input');
      inp.focus();
      inp.value = 'Cons. Joana';
      inp.dispatchEvent(new Event('blur'));
    });

    // Concluir Regulares e Avancada em lote e salvar investidura com datas
    await browser.click('#classeDetalheContainer button[onclick*="\'regular\'"]');
    await browser.waitFor(() => document.getElementById('invRegCheck').checked === true, 5000);
    await browser.click('#classeDetalheContainer button[onclick*="\'avancada\'"]');
    await browser.waitFor(() => document.getElementById('invAvaCheck').checked === true, 5000);

    await browser.fill('#invRegDate', '2025-05-18');
    await browser.fill('#invAvaDate', '2025-11-09');
    await browser.fill('#invAvaliador', 'Dir. Roberto');
    await browser.click('#classeDetalheContainer button[onclick*="salvarInvestiduraClasse"]');
    await browser.waitFor(async () => {
      const toast = (document.getElementById('toastMsg')?.innerText || '').toLowerCase();
      if (!toast.includes('investidura') && !toast.includes('salvo')) return false;
      const r = await fetch('/api/classes/AMIGO');
      if (!r.ok) return false;
      const j = await r.json();
      return (
        j.sucesso &&
        j.dados?.investidura?.data_investidura_regular === '2025-05-18' &&
        j.dados?.investidura?.data_investidura_avancada === '2025-11-09'
      );
    }, 8000);

    // Aguardar re-renderizacao de carregarClassesResumo() na pill de Amigo
    await browser.waitFor(() => {
      const txt = document.querySelector('#classesSelectorGrid .class-pill-card')?.innerText || '';
      const nonReg = txt.split(/\r?\n/).filter((l) => !/^\s*Regular:/i.test(l)).join('\n');
      const inv = txt.match(/Investid[ao]/gi) || [];
      return (
        /Avan[çc]ad[ao]\s*[:\-–]?\s*(100%|Investid|\d+\/\d+|2025-11-09)/i.test(txt) ||
        /2025-11-09/.test(txt) ||
        inv.length >= 2 ||
        /Amigo da Natureza\s*[:\-–]\s*(100%|Investid)/i.test(nonReg)
      );
    }, 2500).catch(() => {});

    const amigoPillText = await browser.eval(() => {
      const pill = document.querySelector('#classesSelectorGrid .class-pill-card');
      return pill ? pill.innerText : '';
    });
    assert.ok(amigoPillText.includes('Amigo da Natureza'), 'Pill de Amigo deve exibir classe avancada');
    const nonRegularPillText = amigoPillText
      .split(/\r?\n/)
      .filter((line) => !/^\s*Regular:/i.test(line))
      .join('\n');
    const investidoMatches = amigoPillText.match(/Investid[ao]/gi) || [];
    const hasExplicitAdvancedStatus =
      /Avan[çc]ad[ao]\s*[:\-–]?\s*(100%|Investid|\d+\/\d+|2025-11-09)/i.test(amigoPillText) ||
      /2025-11-09/.test(amigoPillText) ||
      investidoMatches.length >= 2 ||
      /Amigo da Natureza\s*[:\-–]\s*(100%|Investid)/i.test(nonRegularPillText);
    assert.ok(
      hasExplicitAdvancedStatus,
      `Pill de Amigo deve refletir conclusao/investidura avancada explicitamente (recebido: ${JSON.stringify(amigoPillText)})`
    );

    // -----------------------------------------------------------------------
    // 6. Cartao Virtual
    // -----------------------------------------------------------------------
    await browser.click('#navModCartao');
    await browser.waitForSelector('#viewCartao:not(.hidden)');
    await browser.waitFor(() => document.querySelectorAll('#cartaoVirtualRender .vc-esp-item').length === 80, 8000);

    const vcData = await browser.eval(() => {
      const name = document.querySelector('#cartaoVirtualRender .vc-identity h2')?.innerText || '';
      const info = document.querySelector('#cartaoVirtualRender .vc-info-grid')?.innerText || '';
      const firstBox = document.querySelector('#cartaoVirtualRender .vc-class-box')?.innerText || '';
      const espItems = document.querySelectorAll('#cartaoVirtualRender .vc-esp-columns .vc-esp-item').length;
      return { name, info, firstBox, espItems };
    });

    assert.ok(vcData.name.includes('Ana Beatriz Lima'), `Cartao deve mostrar Ana Beatriz Lima (obteve: ${vcData.name})`);
    assert.ok(vcData.info.includes('80 Concluídas'), `Cartao deve mostrar 80 Concluídas (obteve: ${vcData.info})`);
    assert.ok(vcData.info.includes('1 Investida(s)'), `Cartao deve mostrar 1 Investida(s) (obteve: ${vcData.info})`);
    assert.ok(vcData.firstBox.includes('INVESTIDO'), 'Cartao de Amigo deve mostrar INVESTIDO');
    assert.ok(vcData.firstBox.includes('2025-05-18'), 'Cartao de Amigo deve mostrar data regular 2025-05-18');
    assert.ok(vcData.firstBox.includes('Amigo da Natureza'), 'Cartao de Amigo deve mostrar Amigo da Natureza');
    assert.ok(vcData.firstBox.includes('2025-11-09'), 'Cartao de Amigo deve mostrar data avancada 2025-11-09');
    assert.ok(vcData.firstBox.includes('Aval.: Dir. Roberto'), 'Cartao de Amigo deve mostrar Aval.: Dir. Roberto');
    assert.equal(vcData.espItems, 80);

    // -----------------------------------------------------------------------
    // 7. Exportacao CSV via cookie de sessao
    // -----------------------------------------------------------------------
    const csvResp = await browser.eval(async () => {
      const r = await fetch('/api/exportar/csv');
      const buf = await r.arrayBuffer();
      const body = new TextDecoder('utf-8', { ignoreBOM: true }).decode(buf);
      return {
        status: r.status,
        contentType: r.headers.get('content-type') || '',
        body
      };
    });
    assert.equal(csvResp.status, 200);
    assert.ok(csvResp.contentType.includes('text/csv'), `Content-Type inesperado: ${csvResp.contentType}`);
    assert.equal(csvResp.body.startsWith('\uFEFF'), true, 'CSV deve iniciar com BOM UTF-8');
    assert.ok(csvResp.body.includes('TABELA 1: ESPECIALIDADES NA FAIXA (ORDEM ALFABETICA - TOTAL: 80)'));
    assert.ok(csvResp.body.includes('TABELA 2: METAS FUTURAS - QUERO FAZER (SEPARADAS - TOTAL: 5)'));
    assert.ok(csvResp.body.includes('Total na Faixa;80'));
    assert.ok(csvResp.body.includes('Metas de Estudo (Separadas);5'));
    assert.equal(csvResp.body.includes('Total na Faixa;85'), false, 'CSV nunca pode somar 80+5 como 85');

    // -----------------------------------------------------------------------
    // 8. Reinicio do servidor no mesmo DB temporario e verificacao de persistencia
    // -----------------------------------------------------------------------
    srv = await srv.restart();

    // Sessao persistida em SQLite sobrevive ao reinicio no mesmo host (RFC 6265);
    // validamos restauracao automatica da sessao, logout via UI e novo login limpo.
    await browser.goto(srv.baseUrl, { waitSelector: '#appShell:not(.hidden)' });
    await browser.waitFor(
      () => document.getElementById('headerUserName').innerText.trim() === 'Ana Beatriz Lima',
      8000
    );
    await browser.click('.btn-top-logout');
    await browser.waitForSelector('#authScreen:not(.hidden)');

    await browser.loginViaUI(srv.baseUrl, 'ana.lima', 'SenhaForte2026');
    await browser.waitFor(() => document.getElementById('countFaixa').innerText.trim() === '80', 8000);

    assert.equal(await browser.eval(() => document.getElementById('countMetas').innerText.trim()), '5');
    assert.equal(await browser.eval(() => document.getElementById('navBadgeClasses').innerText.trim()), '1/7');

    await browser.waitFor(
      () => document.getElementById('specialtiesTableBody').innerText.includes('Astronomia Observacional Clube'),
      8000
    );
    const persistedCustom = await browser.eval(() =>
      document.getElementById('specialtiesTableBody').innerText.includes('Astronomia Observacional Clube')
    );
    assert.equal(persistedCustom, true, 'Especialidade avulsa deve persistir apos reinicio do servidor');

    await browser.click('#navModCartao');
    await browser.waitForSelector('#viewCartao:not(.hidden)');
    await browser.waitFor(() => document.querySelectorAll('#cartaoVirtualRender .vc-esp-item').length === 80, 8000);
    const persistedBox = await browser.eval(() => document.querySelector('#cartaoVirtualRender .vc-class-box')?.innerText || '');
    assert.ok(persistedBox.includes('2025-05-18'), 'Data regular deve persistir apos reinicio');
    assert.ok(persistedBox.includes('2025-11-09'), 'Data avancada deve persistir apos reinicio');

    // Verificar que a conta padrao 'milton' no DB temporario segue integra (80 faixa + 5 metas + 6 classes)
    const miltonApi = createCookieClient(srv.baseUrl);
    const miltonLogin = await miltonApi.post('/api/auth/login', { username: 'milton', password: '123456' });
    assert.equal(miltonLogin.status, 200);
    const miltonStats = await miltonApi.get('/api/estatisticas');
    assert.equal(miltonStats.json.dados.total_faixa, 80);
    assert.equal(miltonStats.json.dados.metas_ativas, 5);
    assert.equal(miltonStats.json.dados.classes_investidas, 6);
  });
});
