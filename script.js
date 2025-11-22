const storageKey = 'ygima-gestao';
const backupKey = 'ygima-backup';
const modoFacilKey = 'ygima-modoFacil';
const sectionKey = 'ygima-section';

let state = {
  imoveis: [],
  inquilinos: [],
  contratos: [],
  recebimentos: [],
  despesas: [],
  contasTributos: [],
  configuracoes: {}
};

let dashboardCharts = { recebimentos: null, despesas: null };
let proximosDias = 15;
let currentModalSubmit = null;
let modoFacilAtivo = false;

document.addEventListener('DOMContentLoaded', () => {
  carregarDados();
  carregarModoFacil();
  setupNavigation();
  setupListeners();
  updateHeaderDates();
  gerarRecebimentosAutomaticos();
  const sec = localStorage.getItem(sectionKey) || 'dashboard';
  showSection(sec, false);
  renderAll();
  toggleProximosButtons(proximosDias);
  if (window.lucide) lucide.createIcons();
});

function carregarDados() {
  const raw = localStorage.getItem(storageKey);
  if (raw) {
    try {
      state = JSON.parse(raw);
    } catch (err) {
      console.error('Erro ao ler storage', err);
    }
  }

  state.configuracoes = state.configuracoes || {
    empresaNome: 'Ygima',
    taxaImobiliariaPadrao: 8,
    vencimentoPadrao: 5
  };

}

function carregarModoFacil() {
  modoFacilAtivo = localStorage.getItem(modoFacilKey) === 'true';
  aplicarModoFacil();
}

function salvarDados() {
  localStorage.setItem(storageKey, JSON.stringify(state));
  localStorage.setItem(backupKey, JSON.stringify({ data: state, savedAt: new Date().toISOString() }));
}

function uid() {
  return Math.random().toString(36).slice(2, 9) + Date.now().toString(36);
}

function buildDate(monthStr, day) {
  const [year, month] = monthStr.split('-').map(Number);
  const paddedDay = String(Math.min(day, 28)).padStart(2, '0');
  return `${year}-${String(month).padStart(2, '0')}-${paddedDay}`;
}

function monthKey(date = new Date()) {
  return date.toISOString().slice(0, 7);
}

function prevMonth(monthStr) {
  const [y, m] = monthStr.split('-').map(Number);
  const date = new Date(y, m - 2, 1);
  return date.toISOString().slice(0, 7);
}

function setupNavigation() {
  const navLinks = document.querySelectorAll('.nav-link');
  navLinks.forEach(btn => {
    btn.addEventListener('click', () => {
      showSection(btn.dataset.section);
      closeSidebar();
    });
  });
}

function showSection(section, skipPersist = false) {
  document.querySelectorAll('.section').forEach(sec => sec.classList.add('hidden'));
  const target = document.getElementById(`${section}-section`) || document.getElementById('dashboard-section');
  if (target) target.classList.remove('hidden');

  document.querySelectorAll('.nav-link').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.section === section);
  });

  if (!skipPersist) {
    localStorage.setItem(sectionKey, section);
  }

  const pageTitle = document.getElementById('page-title');
  const pageSubtitle = document.getElementById('page-subtitle');
  const titles = {
    dashboard: { title: 'Painel Geral', subtitle: 'Resumo rápido e próximos vencimentos.' },
    imoveis: { title: 'Imóveis', subtitle: 'Cadastre, edite e filtre seus imóveis.' },
    inquilinos: { title: 'Inquilinos', subtitle: 'Dados de contato e gestão de locatários.' },
    contratos: { title: 'Contratos', subtitle: 'Relacione imóveis e inquilinos e defina regras.' },
    recebimentos: { title: 'Recebimentos', subtitle: 'Aluguéis do mês: status, vencimento e pagamento.' },
    despesas: { title: 'Despesas', subtitle: 'Controle seus custos e categorias.' },
    contas: { title: 'Contas & Tributos', subtitle: 'Água, luz e IPTU organizados por imóvel.' },
    config: { title: 'Configurações', subtitle: 'Preferências e limpeza de dados.' }
  };
  const selected = titles[section] || titles.dashboard;
  if (pageTitle) pageTitle.textContent = selected.title;
  if (pageSubtitle) pageSubtitle.textContent = selected.subtitle;
}

function setupListeners() {
  document.getElementById('novo-imovel').addEventListener('click', () => openImovelModal());
  document.getElementById('novo-inquilino').addEventListener('click', () => openInquilinoModal());
  document.getElementById('novo-contrato').addEventListener('click', () => openContratoModal());
  document.getElementById('novo-recebimento').addEventListener('click', () => openRecebimentoModal());
  document.getElementById('nova-despesa').addEventListener('click', () => openDespesaModal());
  document.getElementById('nova-agua').addEventListener('click', () => openContaModal('agua'));
  document.getElementById('nova-luz').addEventListener('click', () => openContaModal('luz'));
  document.getElementById('novo-iptu').addEventListener('click', () => openContaModal('iptu'));
  document.getElementById('form-config').addEventListener('submit', salvarConfiguracoes);
  document.getElementById('limpar-dados').addEventListener('click', limparDados);
  document.getElementById('btn-backup-exportar').addEventListener('click', exportarBackup);
  document.getElementById('btn-backup-importar').addEventListener('click', () => document.getElementById('input-backup').click());
  document.getElementById('input-backup').addEventListener('change', importarBackup);
  document.getElementById('btn-backup-salvar').addEventListener('click', salvarBackupLocal);
  document.getElementById('btn-backup-restaurar').addEventListener('click', restaurarBackupLocal);

  document.getElementById('busca-imovel').addEventListener('input', renderImoveis);
  document.getElementById('filtro-tipo-imovel').addEventListener('change', renderImoveis);
  document.getElementById('filtro-situacao-imovel').addEventListener('change', renderImoveis);

  document.getElementById('busca-inquilino').addEventListener('input', renderInquilinos);
  document.getElementById('filtro-situacao-contrato').addEventListener('change', renderContratos);

  document.getElementById('filtro-data-inicio-recebimento').addEventListener('change', renderRecebimentos);
  document.getElementById('filtro-data-fim-recebimento').addEventListener('change', renderRecebimentos);
  document.getElementById('filtro-status-recebimento').addEventListener('change', renderRecebimentos);
  document.getElementById('filtro-imovel-recebimento').addEventListener('change', renderRecebimentos);
  document.getElementById('filtro-inquilino-recebimento').addEventListener('change', renderRecebimentos);

  document.getElementById('filtro-data-inicio-despesa').addEventListener('change', renderDespesas);
  document.getElementById('filtro-data-fim-despesa').addEventListener('change', renderDespesas);
  document.getElementById('filtro-categoria-despesa').addEventListener('change', renderDespesas);

  document.getElementById('filtro-imovel-conta').addEventListener('change', renderContas);

  document.getElementById('btnProximos7').addEventListener('click', () => { proximosDias = 7; renderDashboard(); toggleProximosButtons(7); });
  document.getElementById('btnProximos15').addEventListener('click', () => { proximosDias = 15; renderDashboard(); toggleProximosButtons(15); });

  document.getElementById('modal-close').addEventListener('click', closeModal);
  document.getElementById('modal-backdrop').addEventListener('click', (e) => {
    if (e.target.id === 'modal-backdrop') closeModal();
  });

  const easyToggle = document.getElementById('easy-mode-toggle');
  if (easyToggle) easyToggle.addEventListener('click', toggleModoFacil);

  const menuToggle = document.getElementById('menu-toggle');
  const overlay = document.getElementById('mobile-overlay');
  if (menuToggle) menuToggle.addEventListener('click', toggleSidebar);
  if (overlay) overlay.addEventListener('click', closeSidebar);
}

function toggleProximosButtons(value) {
  document.getElementById('btnProximos7').setAttribute('aria-pressed', value === 7);
  document.getElementById('btnProximos15').setAttribute('aria-pressed', value === 15);
}

function toggleSidebar() {
  const overlay = document.getElementById('mobile-overlay');
  const isOpen = document.body.classList.toggle('sidebar-open');
  if (overlay) overlay.classList.toggle('hidden', !isOpen);
}

function closeSidebar() {
  const overlay = document.getElementById('mobile-overlay');
  document.body.classList.remove('sidebar-open');
  if (overlay) overlay.classList.add('hidden');
}

function renderAll() {
  gerarRecebimentosAutomaticos();
  normalizeRecebimentos();
  renderDashboard();
  renderImoveis();
  renderInquilinos();
  renderContratos();
  renderRecebimentos();
  renderDespesas();
  renderContas();
  renderConfiguracoes();
  salvarDados();
}

function updateHeaderDates() {
  const now = new Date();
  const formatter = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' });
  document.getElementById('current-month').textContent = formatter.format(now);
  document.getElementById('today-date').textContent = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' }).format(now);
}

function normalizeRecebimentos() {
  const today = new Date();
  state.recebimentos.forEach(r => {
    if (r.status === 'Pago') return;
    const venc = parseDate(r.vencimento);
    r.status = venc < today ? 'Atrasado' : 'Em aberto';
  });
}

function renderDashboard() {
  const cardsContainer = document.getElementById('dashboard-cards');
  const now = new Date();
  const mesAtual = now.getMonth();
  const anoAtual = now.getFullYear();

  const recebimentosMes = state.recebimentos.filter(r => {
    const d = parseDate(r.vencimento);
    return d.getMonth() === mesAtual && d.getFullYear() === anoAtual;
  });

  const totalReceber = recebimentosMes.filter(r => r.status !== 'Pago').reduce((acc, r) => acc + Number(r.valor || 0), 0);
  const totalRecebido = state.recebimentos.filter(r => r.status === 'Pago' && matchMonth(r.dataPagamento || r.vencimento, mesAtual, anoAtual)).reduce((acc, r) => acc + Number(r.valorRecebido || r.valor || 0), 0);
  const totalAtrasado = state.recebimentos.filter(r => r.status === 'Atrasado' && matchMonth(r.vencimento, mesAtual, anoAtual)).reduce((acc, r) => acc + Number(r.valor || 0), 0);
  const despesasMes = state.despesas.filter(d => matchMonth(d.data, mesAtual, anoAtual)).reduce((acc, d) => acc + Number(d.valor || 0), 0);
  const resultado = totalRecebido - despesasMes;
  const ativos = state.contratos.filter(c => c.situacao === 'Ativo').length;

  const indicators = [
    { label: 'Total a receber (mês)', value: totalReceber },
    { label: 'Total recebido (mês)', value: totalRecebido, helper: `Resultado: ${formatCurrency(resultado)}`, helperClass: resultado >= 0 ? '' : 'negative' },
    { label: 'Total em atraso', value: totalAtrasado },
    { label: 'Despesas do mês', value: despesasMes },
    { label: 'Resultado do mês', value: resultado, helper: ativos + ' contratos ativos', helperClass: resultado >= 0 ? '' : 'negative' },
    { label: 'Contratos ativos', value: ativos }
  ];

  cardsContainer.innerHTML = indicators.map(ind => `
    <div class="card indicator">
      <span class="label">${ind.label}</span>
      <span class="value">${typeof ind.value === 'number' ? formatCurrency(ind.value) : ind.value}</span>
      ${ind.helper ? `<span class="helper ${ind.helperClass || ''}">${ind.helper}</span>` : ''}
    </div>
  `).join('');

  renderCharts();
  renderProximos();
}

function renderProximos() {
  const tbody = document.getElementById('lista-proximos');
  const today = new Date();
  const proximos = state.recebimentos
    .filter(r => {
      const d = parseDate(r.vencimento);
      const diff = (d - today) / (1000 * 60 * 60 * 24);
      return diff >= 0 && diff <= proximosDias;
    })
    .sort((a, b) => parseDate(a.vencimento) - parseDate(b.vencimento))
    .slice(0, 20);

  if (!proximos.length) {
    tbody.innerHTML = `<tr><td colspan="7">Sem vencimentos no período.</td></tr>`;
    return;
  }

  tbody.innerHTML = proximos.map(r => {
    const contrato = state.contratos.find(c => c.id === r.contratoId);
    const imovel = contrato ? getImovelNome(contrato.imovelId) : '';
    const inquilino = contrato ? getInquilinoNome(contrato.inquilinoId) : '';
    const statusClass = statusClassName(r.status);
    return `
      <tr>
        <td>${contrato ? contrato.id.slice(-5).toUpperCase() : '--'}</td>
        <td>${imovel}</td>
        <td>${inquilino}</td>
        <td>${r.mesReferencia || r.referencia || '-'}</td>
        <td>${formatDate(r.vencimento)}</td>
        <td><span class="status ${statusClass}">${r.status}</span></td>
        <td>${formatCurrency(r.valor)}</td>
      </tr>
    `;
  }).join('');
}

function renderCharts() {
  renderRecebimentosChart();
  renderDespesasChart();
}

function renderRecebimentosChart() {
  const ctx = document.getElementById('chart-recebimentos').getContext('2d');
  const months = lastMonths(8);
  const data = months.map(m => {
    const [year, month] = m.key.split('-').map(Number);
    const total = state.recebimentos
      .filter(r => matchMonth(r.vencimento, month - 1, year))
      .reduce((acc, r) => acc + Number(r.valorRecebido || r.valor || 0), 0);
    return total;
  });

  if (dashboardCharts.recebimentos) dashboardCharts.recebimentos.destroy();
  dashboardCharts.recebimentos = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: months.map(m => m.label),
      datasets: [{
        label: 'Recebimentos',
        data,
        backgroundColor: 'rgba(28, 139, 141, 0.3)',
        borderColor: 'rgba(28, 139, 141, 0.9)',
        borderWidth: 2,
        borderRadius: 6
      }]
    },
    options: {
      plugins: { legend: { display: false } },
      scales: { y: { ticks: { callback: v => formatCurrency(v) } } }
    }
  });
}

function renderDespesasChart() {
  const ctx = document.getElementById('chart-despesas').getContext('2d');
  const grupos = {};
  state.despesas.forEach(d => {
    grupos[d.categoria] = (grupos[d.categoria] || 0) + Number(d.valor || 0);
  });
  const labels = Object.keys(grupos);
  const data = Object.values(grupos);

  if (dashboardCharts.despesas) dashboardCharts.despesas.destroy();
  dashboardCharts.despesas = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: labels.length ? labels : ['Sem dados'],
      datasets: [{
        data: data.length ? data : [1],
        backgroundColor: ['#1c8b8d', '#34d399', '#60a5fa', '#fbbf24', '#f87171', '#a855f7']
      }]
    },
    options: { plugins: { legend: { position: 'bottom' } } }
  });
}

function renderImoveis() {
  const tbody = document.getElementById('tabela-imoveis');
  const termo = document.getElementById('busca-imovel').value.toLowerCase();
  const tipo = document.getElementById('filtro-tipo-imovel').value;
  const situacao = document.getElementById('filtro-situacao-imovel').value;

  const filtrados = state.imoveis.filter(i => {
    const matchBusca = i.nome.toLowerCase().includes(termo) || i.endereco.toLowerCase().includes(termo);
    const matchTipo = !tipo || i.tipo === tipo;
    const matchSit = !situacao || i.situacao === situacao;
    return matchBusca && matchTipo && matchSit;
  });

  tbody.innerHTML = filtrados.map(i => `
    <tr>
      <td>
        <div>${i.nome}</div>
        <div class="table-secondary">${i.endereco}</div>
      </td>
      <td>${i.tipo || '-'}</td>
      <td>${formatCurrency(i.valorBase || 0)}</td>
      <td><span class="status ${i.situacao === 'Ativo' ? 'ativo' : 'encerrado'}">${i.situacao || '-'}</span></td>
      <td>${i.dataReajuste ? formatDate(i.dataReajuste) : '-'}</td>
      <td>${i.valorIPTU ? formatCurrency(i.valorIPTU) : '-'}</td>
      <td class="actions-cell">
        <button class="ghost small" onclick="openImovelModal('${i.id}')">Editar</button>
        <button class="ghost small danger" onclick="excluirImovel('${i.id}')">Excluir</button>
      </td>
    </tr>
  `).join('') || `<tr><td colspan="7">Nenhum imóvel cadastrado.</td></tr>`;

  preencherSelectsRelacionados();
}

function openImovelModal(id) {
  const imovel = state.imoveis.find(i => i.id === id);
  const title = imovel ? 'Editar imóvel' : 'Novo imóvel';
  const formHtml = `
    <div class="form-grid">
      <label>Nome / Apelido<input name="nome" required value="${imovel?.nome || ''}"></label>
      <label>Endereço<input name="endereco" required value="${imovel?.endereco || ''}"></label>
      <label>Tipo<input name="tipo" list="tipos-imovel" value="${imovel?.tipo || ''}" placeholder="Casa, apartamento..."></label>
      <label>Valor base do aluguel<input type="number" name="valorBase" min="0" step="0.01" required value="${imovel?.valorBase || ''}"></label>
      <label>Dia de vencimento padrão<input type="number" name="vencimentoPadrao" min="1" max="28" value="${imovel?.vencimentoPadrao || state.configuracoes.vencimentoPadrao || ''}"></label>
      <label>Situação<select name="situacao">
        <option ${!imovel || imovel?.situacao === 'Ativo' ? 'selected' : ''}>Ativo</option>
        <option ${imovel?.situacao === 'Inativo' ? 'selected' : ''}>Inativo</option>
      </select></label>
      <label>Data do último reajuste (opcional)<input type="text" name="dataReajuste" value="${imovel?.dataReajuste || ''}" placeholder="Digite se precisar"></label>
      <label>% de reajuste aplicado<input type="number" name="percentualReajuste" min="0" step="0.1" value="${imovel?.percentualReajuste || ''}"></label>
      <label>Valor anual do IPTU<input type="number" name="valorIPTU" min="0" step="0.01" value="${imovel?.valorIPTU || ''}"></label>
    </div>
    <label>Observações<textarea name="observacoes">${imovel?.observacoes || ''}</textarea></label>
    <div class="actions">
      <button type="submit" class="primary">Salvar</button>
    </div>
    <datalist id="tipos-imovel">
      <option>Apartamento</option><option>Casa</option><option>Sala comercial</option><option>Galpão</option><option>Terreno</option>
    </datalist>
  `;

  openModal(title, formHtml, (data) => {
    const novo = {
      id: imovel?.id || uid(),
      nome: data.get('nome'),
      endereco: data.get('endereco'),
      tipo: data.get('tipo'),
      valorBase: Number(data.get('valorBase')) || 0,
      vencimentoPadrao: Number(data.get('vencimentoPadrao')) || state.configuracoes.vencimentoPadrao,
      situacao: data.get('situacao'),
      dataReajuste: data.get('dataReajuste'),
      percentualReajuste: Number(data.get('percentualReajuste')) || '',
      valorIPTU: Number(data.get('valorIPTU')) || '',
      observacoes: data.get('observacoes')
    };
    if (imovel) {
      state.imoveis = state.imoveis.map(i => i.id === imovel.id ? novo : i);
    } else {
      state.imoveis.push(novo);
    }
    salvarDados();
    renderImoveis();
    closeModal();
    showToast('Imóvel salvo.');
  });
}

function excluirImovel(id) {
  if (!confirm('Excluir este imóvel?')) return;
  state.imoveis = state.imoveis.filter(i => i.id !== id);
  salvarDados();
  renderImoveis();
  renderContratos();
  renderRecebimentos();
}

function renderInquilinos() {
  const tbody = document.getElementById('tabela-inquilinos');
  const termo = document.getElementById('busca-inquilino').value.toLowerCase();
  const filtrados = state.inquilinos.filter(i => i.nome.toLowerCase().includes(termo));

  tbody.innerHTML = filtrados.map(i => `
    <tr>
      <td>${i.nome}</td>
      <td>${i.cpfCnpj || '-'}</td>
      <td>${i.telefone || '-'}</td>
      <td>${i.email || '-'}</td>
      <td class="actions-cell">
        <button class="ghost small" onclick="openInquilinoModal('${i.id}')">Editar</button>
        <button class="ghost small danger" onclick="excluirInquilino('${i.id}')">Excluir</button>
      </td>
    </tr>
  `).join('') || `<tr><td colspan="5">Nenhum inquilino cadastrado.</td></tr>`;

  preencherSelectsRelacionados();
}

function openInquilinoModal(id) {
  const inq = state.inquilinos.find(i => i.id === id);
  const title = inq ? 'Editar inquilino' : 'Novo inquilino';
  const formHtml = `
    <div class="form-grid">
      <label>Nome completo<input name="nome" required value="${inq?.nome || ''}"></label>
      <label>CPF/CNPJ<input name="cpfCnpj" value="${inq?.cpfCnpj || ''}"></label>
      <label>Telefone<input name="telefone" value="${inq?.telefone || ''}"></label>
      <label>E-mail<input type="email" name="email" value="${inq?.email || ''}"></label>
    </div>
    <label>Observações<textarea name="observacoes">${inq?.observacoes || ''}</textarea></label>
    <div class="actions"><button class="primary" type="submit">Salvar</button></div>
  `;

  openModal(title, formHtml, (data) => {
    const novo = {
      id: inq?.id || uid(),
      nome: data.get('nome'),
      cpfCnpj: data.get('cpfCnpj'),
      telefone: data.get('telefone'),
      email: data.get('email'),
      observacoes: data.get('observacoes')
    };
    if (inq) state.inquilinos = state.inquilinos.map(i => i.id === inq.id ? novo : i);
    else state.inquilinos.push(novo);
    salvarDados();
    renderInquilinos();
    closeModal();
    showToast('Inquilino salvo.');
  });
}

function excluirInquilino(id) {
  if (!confirm('Excluir este inquilino?')) return;
  state.inquilinos = state.inquilinos.filter(i => i.id !== id);
  salvarDados();
  renderInquilinos();
  renderContratos();
  renderRecebimentos();
}

function renderContratos() {
  const tbody = document.getElementById('tabela-contratos');
  const filtro = document.getElementById('filtro-situacao-contrato').value;
  const filtrados = state.contratos.filter(c => !filtro || c.situacao === filtro);

  tbody.innerHTML = filtrados.map(c => {
    const imovel = getImovelNome(c.imovelId);
    const inquilino = getInquilinoNome(c.inquilinoId);
    const repasse = c.tipoRepasse || c.recebedor || '-';
    return `
      <tr>
        <td>${imovel}</td>
        <td>${inquilino}</td>
        <td>${formatCurrency(c.valor || 0)}</td>
        <td>Dia ${c.vencimento || '-'}</td>
        <td><span class="status ${c.situacao === 'Ativo' ? 'ativo' : 'encerrado'}">${c.situacao}</span></td>
        <td>${repasse}</td>
        <td class="actions-cell">
          <button class="ghost small" onclick="openContratoModal('${c.id}')">Editar</button>
          ${c.situacao === 'Ativo' ? `<button class="ghost small" onclick="encerrarContrato('${c.id}')">Encerrar</button>` : ''}
          <button class="ghost small danger" onclick="excluirContrato('${c.id}')">Excluir</button>
        </td>
      </tr>
    `;
  }).join('') || `<tr><td colspan="7">Nenhum contrato.</td></tr>`;

  preencherSelectsRelacionados();
}

function openContratoModal(id) {
  const contrato = state.contratos.find(c => c.id === id);
  const title = contrato ? 'Editar contrato' : 'Novo contrato';
  const formHtml = `
    <div class="form-grid">
      <label>Imóvel<select name="imovelId" id="contrato-imovel" required>
        ${state.imoveis.map(i => `<option value="${i.id}" ${i.id === contrato?.imovelId ? 'selected' : ''}>${i.nome}</option>`).join('')}
      </select></label>
      <label>Inquilino<select name="inquilinoId" id="contrato-inquilino" required>
        ${state.inquilinos.map(i => `<option value="${i.id}" ${i.id === contrato?.inquilinoId ? 'selected' : ''}>${i.nome}</option>`).join('')}
      </select></label>
      <label>Valor do aluguel<input type="number" id="contrato-valor" name="valor" step="0.01" required value="${contrato?.valor || ''}"></label>
      <label>Dia de vencimento<input type="number" name="vencimento" id="contrato-vencimento" min="1" max="28" value="${contrato?.vencimento || state.configuracoes.vencimentoPadrao || 5}"></label>
      <label>Data de início (opcional)<input type="text" name="inicio" value="${contrato?.inicio || ''}" placeholder="Digite se precisar"></label>
      <label>Data de término (opcional)<input type="text" name="termino" value="${contrato?.termino || ''}" placeholder="Digite se precisar"></label>
      <label>Situação<select name="situacao">
        <option ${!contrato || contrato?.situacao === 'Ativo' ? 'selected' : ''}>Ativo</option>
        <option ${contrato?.situacao === 'Encerrado' ? 'selected' : ''}>Encerrado</option>
      </select></label>
      <label>Tipo de repasse<select name="tipoRepasse" id="contrato-repasse">
        <option ${contrato?.tipoRepasse === 'Próprio' ? 'selected' : ''}>Próprio</option>
        <option ${contrato?.tipoRepasse === 'Imobiliária Ygima' ? 'selected' : ''}>Imobiliária Ygima</option>
        <option ${contrato?.tipoRepasse === 'Outro' ? 'selected' : ''}>Outro</option>
      </select></label>
      <label>Nome do recebedor<input name="recebedor" value="${contrato?.recebedor || ''}" placeholder="Se repasse para terceiro"></label>
      <label>Taxa da imobiliária (%)<input type="number" name="taxaImobiliaria" step="0.1" value="${contrato?.taxaImobiliaria ?? state.configuracoes.taxaImobiliariaPadrao}"></label>
    </div>
    <label>Observações<textarea name="observacoes">${contrato?.observacoes || ''}</textarea></label>
    <div class="actions"><button class="primary" type="submit">Salvar</button></div>
  `;

  openModal(title, formHtml, (data) => {
    const novo = {
      id: contrato?.id || uid(),
      imovelId: data.get('imovelId'),
      inquilinoId: data.get('inquilinoId'),
      valor: Number(data.get('valor')) || 0,
      vencimento: Number(data.get('vencimento')) || state.configuracoes.vencimentoPadrao,
      inicio: data.get('inicio'),
      termino: data.get('termino'),
      situacao: data.get('situacao'),
      tipoRepasse: data.get('tipoRepasse'),
      recebedor: data.get('recebedor'),
      taxaImobiliaria: Number(data.get('taxaImobiliaria')) || 0,
      observacoes: data.get('observacoes')
    };
    if (contrato) state.contratos = state.contratos.map(c => c.id === contrato.id ? novo : c);
    else state.contratos.push(novo);
    salvarDados();
    renderContratos();
    gerarRecebimentosAutomaticos();
    renderRecebimentos();
    renderDashboard();
    closeModal();
    showToast('Contrato salvo.');
  });

  const imovelSelect = document.getElementById('contrato-imovel');
  const valorInput = document.getElementById('contrato-valor');
  const vencInput = document.getElementById('contrato-vencimento');
  imovelSelect.addEventListener('change', () => {
    const imovel = state.imoveis.find(i => i.id === imovelSelect.value);
    if (imovel) {
      valorInput.value = imovel.valorBase || '';
      vencInput.value = imovel.vencimentoPadrao || state.configuracoes.vencimentoPadrao;
    }
  });
}

function encerrarContrato(id) {
  const contrato = state.contratos.find(c => c.id === id);
  if (!contrato) return;
  contrato.situacao = 'Encerrado';
  salvarDados();
  renderContratos();
  renderRecebimentos();
  showToast('Contrato encerrado.');
}

function excluirContrato(id) {
  if (!confirm('Excluir este contrato?')) return;
  state.contratos = state.contratos.filter(c => c.id !== id);
  state.recebimentos = state.recebimentos.filter(r => r.contratoId !== id);
  salvarDados();
  renderContratos();
  renderRecebimentos();
}

function renderRecebimentos() {
  const tbody = document.getElementById('tabela-recebimentos');
  normalizeRecebimentos();

  const dataInicio = document.getElementById('filtro-data-inicio-recebimento').value;
  const dataFim = document.getElementById('filtro-data-fim-recebimento').value;
  const statusFiltro = document.getElementById('filtro-status-recebimento').value;
  const imovelFiltro = document.getElementById('filtro-imovel-recebimento').value;
  const inquilinoFiltro = document.getElementById('filtro-inquilino-recebimento').value;

  const filtrados = state.recebimentos.filter(r => {
    const contrato = state.contratos.find(c => c.id === r.contratoId);
    const venc = parseDate(r.vencimento);
    const matchData =
      (!dataInicio || venc >= parseDate(dataInicio)) &&
      (!dataFim || venc <= parseDate(dataFim));
    const matchStatus = !statusFiltro || r.status === statusFiltro;
    const matchImovel = !imovelFiltro || (contrato && contrato.imovelId === imovelFiltro);
    const matchInq = !inquilinoFiltro || (contrato && contrato.inquilinoId === inquilinoFiltro);
    return matchData && matchStatus && matchImovel && matchInq;
  }).sort((a, b) => parseDate(a.vencimento) - parseDate(b.vencimento));

  tbody.innerHTML = filtrados.map(r => {
    const contrato = state.contratos.find(c => c.id === r.contratoId);
    const imovel = getImovelNome(contrato?.imovelId);
    const inquilino = getInquilinoNome(contrato?.inquilinoId);
    const statusClass = statusClassName(r.status);
    return `
      <tr class="${r.status === 'Atrasado' ? 'row-alert' : ''}">
        <td>${contrato ? contrato.id.slice(-5).toUpperCase() : '-'}</td>
        <td>${imovel}</td>
        <td>${inquilino}</td>
        <td>${r.mesReferencia || r.referencia || '-'}</td>
        <td>${formatDate(r.vencimento)}</td>
        <td><span class="status ${statusClass}">${r.status}</span></td>
        <td>${formatCurrency(r.valor)}</td>
        <td class="actions-cell">
          ${r.status !== 'Pago' ? `<button class="ghost small" onclick="openPagamentoModal('${r.id}')">Marcar pago</button>` : ''}
          <button class="ghost small" onclick="openRecebimentoModal('${r.id}')">Editar</button>
          <button class="ghost small danger" onclick="excluirRecebimento('${r.id}')">Excluir</button>
        </td>
      </tr>
    `;
  }).join('') || `<tr><td colspan="8">Nenhum recebimento.</td></tr>`;
}

function openRecebimentoModal(id) {
  const rec = state.recebimentos.find(r => r.id === id);
  const title = rec ? 'Editar recebimento' : 'Novo recebimento';
  const formHtml = `
    <div class="form-grid">
      <label>Contrato<select name="contratoId" id="rec-contrato" required>
        ${state.contratos.map(c => `<option value="${c.id}" ${c.id === rec?.contratoId ? 'selected' : ''}>${getImovelNome(c.imovelId)} • ${getInquilinoNome(c.inquilinoId)}</option>`).join('')}
      </select></label>
      <label>Referência (aaaa-mm)<input name="referencia" placeholder="2024-11" value="${rec?.mesReferencia || rec?.referencia || ''}"></label>
      <label>Valor a pagar<input type="number" name="valor" step="0.01" required value="${rec?.valor || ''}"></label>
      <label>Data de vencimento<input type="date" name="vencimento" required value="${rec?.vencimento || ''}"></label>
      <label>Status<select name="status">
        <option ${!rec || rec?.status === 'Em aberto' ? 'selected' : ''}>Em aberto</option>
        <option ${rec?.status === 'Pago' ? 'selected' : ''}>Pago</option>
        <option ${rec?.status === 'Atrasado' ? 'selected' : ''}>Atrasado</option>
      </select></label>
      <label>Tipo de repasse<input name="tipoRepasse" value="${rec?.tipoRepasse || ''}" placeholder="Próprio / Imobiliária"></label>
      <label>Valor repasse<input type="number" step="0.01" name="valorRepasse" value="${rec?.valorRepasse || ''}"></label>
      <label>Taxa da imobiliária (%)<input type="number" name="taxaImobiliaria" step="0.1" value="${rec?.taxaImobiliaria || state.configuracoes.taxaImobiliariaPadrao}"></label>
    </div>
    <div class="form-grid">
      <label>Data de pagamento<input type="date" name="dataPagamento" value="${rec?.dataPagamento || ''}"></label>
      <label>Forma de pagamento<input name="formaPagamento" value="${rec?.formaPagamento || ''}" placeholder="PIX, TED, Boleto"></label>
      <label>Valor recebido<input type="number" step="0.01" name="valorRecebido" value="${rec?.valorRecebido || ''}"></label>
    </div>
    <label>Observações<textarea name="observacoes">${rec?.observacoes || ''}</textarea></label>
    <div class="actions"><button class="primary" type="submit">Salvar</button></div>
  `;

  openModal(title, formHtml, (data) => {
    const contratoId = data.get('contratoId');
    const contrato = state.contratos.find(c => c.id === contratoId);
    const novo = {
      id: rec?.id || uid(),
      contratoId,
      mesReferencia: data.get('referencia') || (data.get('vencimento') || '').slice(0, 7),
      referencia: data.get('referencia'),
      valor: Number(data.get('valor')) || 0,
      vencimento: data.get('vencimento'),
      status: data.get('status'),
      dataPagamento: data.get('dataPagamento'),
      formaPagamento: data.get('formaPagamento'),
      valorRecebido: Number(data.get('valorRecebido')) || '',
      tipoRepasse: data.get('tipoRepasse') || contrato?.tipoRepasse,
      valorRepasse: Number(data.get('valorRepasse')) || '',
      taxaImobiliaria: Number(data.get('taxaImobiliaria')) || contrato?.taxaImobiliaria || 0,
      observacoes: data.get('observacoes')
    };
    if (novo.status === 'Pago' && !novo.dataPagamento) {
      novo.dataPagamento = new Date().toISOString().slice(0, 10);
    }
    if (rec) state.recebimentos = state.recebimentos.map(r => r.id === rec.id ? novo : r);
    else state.recebimentos.push(novo);
    salvarDados();
    renderRecebimentos();
    renderDashboard();
    closeModal();
    showToast('Recebimento salvo.');
  });
}

function openPagamentoModal(id) {
  const rec = state.recebimentos.find(r => r.id === id);
  if (!rec) return;
  const title = 'Marcar como pago';
  const formHtml = `
    <div class="form-grid">
      <label>Data de pagamento<input type="date" name="dataPagamento" value="${new Date().toISOString().slice(0, 10)}"></label>
      <label>Forma de pagamento<input name="formaPagamento" placeholder="PIX, TED..." value="PIX"></label>
      <label>Valor recebido<input type="number" step="0.01" name="valorRecebido" value="${rec.valor}"></label>
    </div>
    <div class="actions"><button class="primary" type="submit">Confirmar</button></div>
  `;
  openModal(title, formHtml, (data) => {
    rec.status = 'Pago';
    rec.dataPagamento = data.get('dataPagamento');
    rec.formaPagamento = data.get('formaPagamento');
    rec.valorRecebido = Number(data.get('valorRecebido')) || rec.valor;
    const taxa = rec.taxaImobiliaria || 0;
    rec.valorRepasse = rec.tipoRepasse === 'Imobiliária Ygima' ? rec.valorRecebido * (1 - taxa / 100) : rec.valorRecebido;
    salvarDados();
    renderRecebimentos();
    renderDashboard();
    closeModal();
    showToast('Pagamento registrado.');
  });
}

function excluirRecebimento(id) {
  if (!confirm('Excluir recebimento?')) return;
  state.recebimentos = state.recebimentos.filter(r => r.id !== id);
  salvarDados();
  renderRecebimentos();
  renderDashboard();
}

function gerarRecebimentosAutomaticos() {
  const mesAtual = monthKey();
  const contratosAtivos = state.contratos.filter(c => c.situacao === 'Ativo');
  let criou = false;

  contratosAtivos.forEach(contrato => {
    const jaExiste = state.recebimentos.some(r => {
      const ref = r.mesReferencia || r.referencia || (r.vencimento || '').slice(0, 7);
      return r.contratoId === contrato.id && ref === mesAtual;
    });
    if (!jaExiste) {
      const vencimento = buildDate(mesAtual, contrato.vencimento || state.configuracoes.vencimentoPadrao || 5);
      const novo = {
        id: uid(),
        contratoId: contrato.id,
        mesReferencia: mesAtual,
        referencia: mesAtual,
        valor: Number(contrato.valor) || 0,
        vencimento,
        status: 'Em aberto',
        dataPagamento: '',
        formaPagamento: '',
        valorRecebido: '',
        tipoRepasse: contrato.tipoRepasse,
        valorRepasse: '',
        taxaImobiliaria: contrato.taxaImobiliaria || state.configuracoes.taxaImobiliariaPadrao || 0,
        observacoes: ''
      };
      state.recebimentos.push(novo);
      criou = true;
    }
  });

  if (criou) salvarDados();
}

function renderDespesas() {
  const tbody = document.getElementById('tabela-despesas');
  const dataInicio = document.getElementById('filtro-data-inicio-despesa').value;
  const dataFim = document.getElementById('filtro-data-fim-despesa').value;
  const catFiltro = document.getElementById('filtro-categoria-despesa').value;

  const filtradas = state.despesas.filter(d => {
    const matchData =
      (!dataInicio || parseDate(d.data) >= parseDate(dataInicio)) &&
      (!dataFim || parseDate(d.data) <= parseDate(dataFim));
    const matchCat = !catFiltro || d.categoria === catFiltro;
    return matchData && matchCat;
  }).sort((a, b) => parseDate(b.data) - parseDate(a.data));

  tbody.innerHTML = filtradas.map(d => `
    <tr>
      <td>${d.descricao}</td>
      <td>${d.categoria}</td>
      <td>${formatCurrency(d.valor)}</td>
      <td>${formatDate(d.data)}</td>
      <td class="actions-cell">
        <button class="ghost small" onclick="openDespesaModal('${d.id}')">Editar</button>
        <button class="ghost small danger" onclick="excluirDespesa('${d.id}')">Excluir</button>
      </td>
    </tr>
  `).join('') || `<tr><td colspan="5">Nenhuma despesa.</td></tr>`;

  renderDashboard();
}

function openDespesaModal(id) {
  const d = state.despesas.find(x => x.id === id);
  const title = d ? 'Editar despesa' : 'Nova despesa';
  const formHtml = `
    <div class="form-grid">
      <label>Descrição<input name="descricao" required value="${d?.descricao || ''}"></label>
      <label>Categoria<select name="categoria">
        ${['Água', 'Luz', 'IPTU', 'Manutenção', 'Honorários', 'Imposto', 'Outros'].map(cat => `<option ${d?.categoria === cat ? 'selected' : ''}>${cat}</option>`).join('')}
      </select></label>
      <label>Valor<input type="number" step="0.01" name="valor" required value="${d?.valor || ''}"></label>
      <label>Data<input type="date" name="data" required value="${d?.data || ''}"></label>
    </div>
    <label>Observações<textarea name="observacoes">${d?.observacoes || ''}</textarea></label>
    <div class="actions"><button class="primary" type="submit">Salvar</button></div>
  `;
  openModal(title, formHtml, (data) => {
    const novo = {
      id: d?.id || uid(),
      descricao: data.get('descricao'),
      categoria: data.get('categoria'),
      valor: Number(data.get('valor')) || 0,
      data: data.get('data'),
      observacoes: data.get('observacoes')
    };
    if (d) state.despesas = state.despesas.map(item => item.id === d.id ? novo : item);
    else state.despesas.push(novo);
    salvarDados();
    renderDespesas();
    renderDashboard();
    closeModal();
    showToast('Despesa salva.');
  });
}

function excluirDespesa(id) {
  if (!confirm('Excluir despesa?')) return;
  state.despesas = state.despesas.filter(d => d.id !== id);
  salvarDados();
  renderDespesas();
  renderDashboard();
}

function renderContas() {
  const filtroImovel = document.getElementById('filtro-imovel-conta').value;
  const aguaBody = document.getElementById('tabela-agua');
  const luzBody = document.getElementById('tabela-luz');
  const iptuBody = document.getElementById('tabela-iptu');

  const filtradas = state.contasTributos.filter(c => !filtroImovel || c.imovelId === filtroImovel);

  const agua = filtradas.filter(c => c.tipo === 'agua');
  const luz = filtradas.filter(c => c.tipo === 'luz');
  const iptu = filtradas.filter(c => c.tipo === 'iptu');

  aguaBody.innerHTML = agua.map(c => `
    <tr>
      <td>${getImovelNome(c.imovelId)}</td>
      <td>${c.matricula || '-'}</td>
      <td>${c.concessionaria || '-'}</td>
      <td class="actions-cell">
        <button class="ghost small" onclick="openContaModal('agua','${c.id}')">Editar</button>
        <button class="ghost small danger" onclick="excluirConta('${c.id}')">Excluir</button>
      </td>
    </tr>
  `).join('') || `<tr><td colspan="4">Nenhuma conta de água.</td></tr>`;

  luzBody.innerHTML = luz.map(c => `
    <tr>
      <td>${getImovelNome(c.imovelId)}</td>
      <td>${c.matricula || '-'}</td>
      <td>${c.concessionaria || '-'}</td>
      <td class="actions-cell">
        <button class="ghost small" onclick="openContaModal('luz','${c.id}')">Editar</button>
        <button class="ghost small danger" onclick="excluirConta('${c.id}')">Excluir</button>
      </td>
    </tr>
  `).join('') || `<tr><td colspan="4">Nenhuma conta de luz.</td></tr>`;

  iptuBody.innerHTML = iptu.map(c => `
    <tr>
      <td>${getImovelNome(c.imovelId)}</td>
      <td>${c.matricula || '-'}</td>
      <td>${c.municipio || '-'}</td>
      <td>${c.valorAnual ? formatCurrency(c.valorAnual) : '-'}</td>
      <td>${c.anoReferencia || '-'}</td>
      <td>${c.vencimentoPrincipal ? formatDate(c.vencimentoPrincipal) : '-'}</td>
      <td class="actions-cell">
        <button class="ghost small" onclick="openContaModal('iptu','${c.id}')">Editar</button>
        <button class="ghost small danger" onclick="excluirConta('${c.id}')">Excluir</button>
      </td>
    </tr>
  `).join('') || `<tr><td colspan="7">Nenhum IPTU.</td></tr>`;

  preencherSelectsRelacionados();
}

function openContaModal(tipo, id) {
  const conta = state.contasTributos.find(c => c.id === id);
  const title = conta ? 'Editar cadastro' : `Novo cadastro de ${tipo.toUpperCase()}`;
  let specificFields = '';
  if (tipo === 'iptu') {
    specificFields = `
      <label>Município<input name="municipio" value="${conta?.municipio || ''}"></label>
      <label>Valor anual<input type="number" step="0.01" name="valorAnual" value="${conta?.valorAnual || ''}"></label>
      <label>Ano de referência<input name="anoReferencia" value="${conta?.anoReferencia || ''}"></label>
      <label>Data de vencimento principal (opcional)<input type="text" name="vencimentoPrincipal" value="${conta?.vencimentoPrincipal || ''}" placeholder="Digite se precisar"></label>
    `;
  } else {
    specificFields = `
      <label>Concessionária<input name="concessionaria" value="${conta?.concessionaria || ''}"></label>
      <label>Código do cliente<input name="codigoCliente" value="${conta?.codigoCliente || ''}"></label>
    `;
  }

  const formHtml = `
    <div class="form-grid">
      <label>Imóvel<select name="imovelId" required>
        ${state.imoveis.map(i => `<option value="${i.id}" ${i.id === conta?.imovelId ? 'selected' : ''}>${i.nome}</option>`).join('')}
      </select></label>
      <label>Número da matrícula / inscrição<input name="matricula" value="${conta?.matricula || ''}"></label>
      ${specificFields}
    </div>
    <label>Observações<textarea name="observacoes">${conta?.observacoes || ''}</textarea></label>
    <div class="actions"><button class="primary" type="submit">Salvar</button></div>
  `;

  openModal(title, formHtml, (data) => {
    const novo = {
      id: conta?.id || uid(),
      tipo,
      imovelId: data.get('imovelId'),
      matricula: data.get('matricula'),
      concessionaria: data.get('concessionaria'),
      codigoCliente: data.get('codigoCliente'),
      municipio: data.get('municipio'),
      valorAnual: Number(data.get('valorAnual')) || '',
      anoReferencia: data.get('anoReferencia'),
      vencimentoPrincipal: data.get('vencimentoPrincipal'),
      observacoes: data.get('observacoes')
    };
    if (conta) state.contasTributos = state.contasTributos.map(c => c.id === conta.id ? novo : c);
    else state.contasTributos.push(novo);
    salvarDados();
    renderContas();
    closeModal();
    showToast('Cadastro salvo.');
  });
}

function excluirConta(id) {
  if (!confirm('Excluir cadastro?')) return;
  state.contasTributos = state.contasTributos.filter(c => c.id !== id);
  salvarDados();
  renderContas();
}

function renderConfiguracoes() {
  document.getElementById('config-nome').value = state.configuracoes.empresaNome || 'Ygima';
  document.getElementById('config-taxa').value = state.configuracoes.taxaImobiliariaPadrao ?? 8;
  document.getElementById('config-vencimento').value = state.configuracoes.vencimentoPadrao ?? 5;
}

function salvarConfiguracoes(e) {
  e.preventDefault();
  state.configuracoes = {
    empresaNome: document.getElementById('config-nome').value || 'Ygima',
    taxaImobiliariaPadrao: Number(document.getElementById('config-taxa').value) || 0,
    vencimentoPadrao: Number(document.getElementById('config-vencimento').value) || 5
  };
  salvarDados();
  renderAll();
  showToast('Configurações salvas.');
}

function limparDados() {
  if (!confirm('Essa ação é irreversível. Limpar todos os dados?')) return;
  localStorage.removeItem(storageKey);
  localStorage.removeItem(backupKey);
  location.reload();
}

function aplicarModoFacil() {
  document.body.classList.toggle('easy-mode', modoFacilAtivo);
  const btn = document.getElementById('easy-mode-toggle');
  if (btn) {
    btn.setAttribute('aria-pressed', modoFacilAtivo);
    btn.innerHTML = `<i data-lucide="sparkles"></i>${modoFacilAtivo ? 'Modo fácil ligado' : 'Modo fácil'}`;
    if (window.lucide) lucide.createIcons();
  }
}

function toggleModoFacil() {
  modoFacilAtivo = !modoFacilAtivo;
  localStorage.setItem(modoFacilKey, modoFacilAtivo);
  aplicarModoFacil();
  showToast(modoFacilAtivo ? 'Modo fácil ligado: letras maiores e contraste alto.' : 'Modo fácil desligado.');
}

function salvarBackupLocal() {
  localStorage.setItem(backupKey, JSON.stringify({ data: state, savedAt: new Date().toISOString() }));
  showToast('Cópia local salva.');
}

function restaurarBackupLocal() {
  const raw = localStorage.getItem(backupKey);
  if (!raw) {
    showToast('Nenhum backup local encontrado.');
    return;
  }
  try {
    const parsed = JSON.parse(raw);
    if (parsed.data) {
      state = parsed.data;
      salvarDados();
      renderAll();
      showToast('Dados restaurados da cópia local.');
    }
  } catch (err) {
    console.error(err);
    showToast('Falha ao restaurar backup.');
  }
}

function exportarBackup() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `ygima-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

function importarBackup(e) {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      if (data && typeof data === 'object') {
        state = data;
        salvarDados();
        renderAll();
        showToast('Backup importado com sucesso.');
      }
    } catch (err) {
      console.error(err);
      showToast('Arquivo inválido.');
    }
  };
  reader.readAsText(file);
  e.target.value = '';
}

function openModal(title, innerHtml, onSubmit) {
  const backdrop = document.getElementById('modal-backdrop');
  const modalTitle = document.getElementById('modal-title');
  const form = document.getElementById('modal-form');
  modalTitle.textContent = title;
  form.innerHTML = innerHtml;
  backdrop.classList.remove('hidden');
  currentModalSubmit = onSubmit;
  form.onsubmit = (e) => {
    e.preventDefault();
    if (typeof currentModalSubmit === 'function') {
      currentModalSubmit(new FormData(form));
    }
  };
}

function closeModal() {
  document.getElementById('modal-backdrop').classList.add('hidden');
  document.getElementById('modal-form').innerHTML = '';
  currentModalSubmit = null;
}

function preencherSelectsRelacionados() {
  const filtroImovel = document.getElementById('filtro-imovel-recebimento');
  const filtroInquilino = document.getElementById('filtro-inquilino-recebimento');
  const filtroImovelConta = document.getElementById('filtro-imovel-conta');

  if (filtroImovel) {
    filtroImovel.innerHTML = `<option value="">Imóvel</option>` + state.imoveis.map(i => `<option value="${i.id}">${i.nome}</option>`).join('');
  }
  if (filtroInquilino) {
    filtroInquilino.innerHTML = `<option value="">Inquilino</option>` + state.inquilinos.map(i => `<option value="${i.id}">${i.nome}</option>`).join('');
  }
  if (filtroImovelConta) {
    filtroImovelConta.innerHTML = `<option value="">Todos os imóveis</option>` + state.imoveis.map(i => `<option value="${i.id}">${i.nome}</option>`).join('');
  }
}

function showToast(msg) {
  const toast = document.getElementById('toast');
  toast.textContent = msg;
  toast.classList.remove('hidden');
  setTimeout(() => toast.classList.add('hidden'), 2200);
}

function parseDate(str) {
  if (!str) return new Date();
  const parts = str.split('-').map(Number);
  if (parts.length >= 3) {
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }
  return new Date(str);
}

function formatDate(str) {
  if (!str) return '-';
  const date = parseDate(str);
  return new Intl.DateTimeFormat('pt-BR').format(date);
}

function formatCurrency(v) {
  return Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function statusClassName(status) {
  const map = { 'Em aberto': 'aberto', 'Pago': 'pago', 'Atrasado': 'atrasado', 'Ativo': 'ativo', 'Encerrado': 'encerrado' };
  return map[status] || '';
}

function getImovelNome(id) {
  return state.imoveis.find(i => i.id === id)?.nome || '-';
}

function getInquilinoNome(id) {
  return state.inquilinos.find(i => i.id === id)?.nome || '-';
}

function matchMonth(dateStr, monthIndex, year) {
  if (!dateStr) return false;
  const d = parseDate(dateStr);
  return d.getMonth() === monthIndex && d.getFullYear() === year;
}

function lastMonths(total) {
  const arr = [];
  const now = new Date();
  for (let i = total - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    arr.push({ label: d.toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' }), key: d.toISOString().slice(0, 7) });
  }
  return arr;
}

window.openImovelModal = openImovelModal;
window.excluirImovel = excluirImovel;
window.openInquilinoModal = openInquilinoModal;
window.excluirInquilino = excluirInquilino;
window.openContratoModal = openContratoModal;
window.encerrarContrato = encerrarContrato;
window.excluirContrato = excluirContrato;
window.openRecebimentoModal = openRecebimentoModal;
window.openPagamentoModal = openPagamentoModal;
window.excluirRecebimento = excluirRecebimento;
window.openDespesaModal = openDespesaModal;
window.excluirDespesa = excluirDespesa;
window.openContaModal = openContaModal;
window.excluirConta = excluirConta;
