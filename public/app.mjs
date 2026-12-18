import { parseOfx, parseCsv, reconcile, suggestTransfers } from './conciliacao.mjs';

const byId = id => document.getElementById(id);
const form = byId('input');
const compareButton = byId('compare');
const nextButton = byId('next');
const steps = [...document.querySelectorAll('#standard-steps li')];
const transferSteps = [...document.querySelectorAll('#transfer-steps li')];
const standardStepsNav = byId('standard-steps');
const transferStepsNav = byId('transfer-steps');
const modeStandardBtn = byId('mode-standard');
const modeTransferBtn = byId('mode-transfer');
const panels = [byId('ofx-step'), byId('csv-step'), byId('results')];
const bankList = byId('bank');
const reviewLayout = document.querySelector('.review-layout');
const detailTitle = byId('detail-title');
const detailPanel = byId('transaction-detail');
const detailMeta = byId('detail-meta');
const detailBody = byId('detail-body');
const narrowReview = matchMedia('(max-width: 799px)');
const ledgerList = byId('ledger');
const ledgerDialog = byId('ledger-dialog');
const openLedger = byId('open-ledger');
const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const LIMIT = 20_000_000;
let busy = false;
let stage = 0;
let selectedId;
let closingAnimation;
let bank = [];
let ledger = [];
let confirmed = new Map();
let reasons = new Map();
let corrections = new Map();
const STORAGE_KEY = 'conciliacao-bancaria-session-v1';
let transferA=[], transferB=[]; const confirmedTransfers=new Map();
const transferPanel = byId('transfer-flow');
const findTransfersBtn = byId('find-transfers');
const transferUploads = ['transfer-a', 'transfer-b'].map(id => {
  const input = byId(id);
  return {
    format: 'ofx',
    input,
    zone: input.nextElementSibling,
    name: byId(`${id}-name`),
    error: byId(`${id}-error`),
    file: null,
  };
});

function setTransferStep(index) {
  transferSteps.forEach((step, number) => {
    if (index === number) step.setAttribute('aria-current', 'step');
    else step.removeAttribute('aria-current');
    step.classList.toggle('passed', number < index);
  });
}

function switchMode(mode) {
  const isTransfer = mode === 'transfer';
  modeStandardBtn.classList.toggle('is-active', !isTransfer);
  modeStandardBtn.setAttribute('aria-selected', String(!isTransfer));
  modeTransferBtn.classList.toggle('is-active', isTransfer);
  modeTransferBtn.setAttribute('aria-selected', String(isTransfer));
  standardStepsNav.hidden = isTransfer;
  transferStepsNav.hidden = !isTransfer;
  transferPanel.hidden = !isTransfer;
  if (isTransfer) {
    form.hidden = true;
    byId('results').hidden = true;
    byId('transfer-title').focus();
  } else {
    openStage(stage);
  }
}

modeStandardBtn.addEventListener('click', () => switchMode('standard'));
modeTransferBtn.addEventListener('click', () => switchMode('transfer'));

function updateTransferControls() {
  findTransfersBtn.disabled = busy || transferUploads.some(upload => !upload.file);
  for (const { input, zone } of transferUploads) {
    input.disabled = busy;
    zone.disabled = busy;
  }
}

for (const upload of transferUploads) {
  bindDropZone(upload, () => updateTransferControls());
}

findTransfersBtn.addEventListener('click', async () => {
  const error = byId('transfer-error');
  error.textContent = '';
  try {
    const [fa, fb] = transferUploads.map(upload => upload.file);
    if (!fa || !fb) throw new Error('Escolha os extratos OFX das duas contas.');
    transferA = parseOfx(await fileText(fa));
    transferB = parseOfx(await fileText(fb));
    if (transferA.length > 5000 || transferB.length > 5000) throw new Error('Cada extrato pode ter até 5.000 registros.');
    confirmedTransfers.clear();
    renderTransfers();
    setTransferStep(1);
  } catch (e) { error.textContent = e.message; }
});
function renderTransfers(){
  const rows=suggestTransfers(transferA,transferB,confirmedTransfers);const list=byId('transfer-pairs');list.replaceChildren();
  if(!rows.length)list.append(make('li','Nenhum par candidato encontrado. Confira datas e valores dos dois extratos.'));
  rows.forEach((pair,index)=>{const item=make('li','','transfer-pair');const label=make('label','','transfer-choice');const check=make('input');check.type='checkbox';check.checked=pair.status==='Sugestão';label.append(check,make('span',`${pair.status==='Ambíguo'?'Revisão necessária':'Sugestão'} · ${money.format(Math.abs(pair.debit.cents)/100)} · ${pair.differenceDays} dia(s)`));item.append(label,entryInfo(pair.debit),make('span','↓ envia · conta A','transfer-direction'),entryInfo(pair.credit),make('span','↑ recebe · conta B','transfer-direction'));
    const reason=make('input');reason.placeholder='Referência/justificativa (opcional)';reason.setAttribute('aria-label','Referência da transferência');const confirm=make('button','Confirmar este par','text-button');confirm.type='button';confirm.addEventListener('click',()=>{if(!check.checked){byId('transfer-summary').textContent='Marque o par antes de confirmar.';return}confirmedTransfers.set(pair.debit.id,pair.credit.id);renderTransfers();byId('transfer-summary').textContent=`Par confirmado${reason.value?`: ${reason.value}`:''}.`});item.append(reason,confirm);list.append(item)});
  byId('transfer-results').hidden=false;byId('transfer-summary').textContent=`${confirmedTransfers.size} confirmado(s) · ${rows.length} par(es) candidato(s). Sugestões não alteram os extratos.`;
}
const uploads = ['ofx', 'csv'].map(format => {
  const input = byId(format);
  return {
    format,
    input,
    zone: input.nextElementSibling,
    name: byId(`${format}-name`),
    error: byId(`${format}-error`),
    file: null,
    entries: null,
  };
});

function make(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function openStage(index) {
  stage = index;
  form.hidden = index === 2;
  panels.forEach((panel, number) => { panel.hidden = index !== number; });
  steps.forEach((step, number) => {
    if (index === number) step.setAttribute('aria-current', 'step');
    else step.removeAttribute('aria-current');
    step.classList.toggle('passed', number < index);
  });
  panels[index].querySelector('h1').focus();
  window.scrollTo(0, 0);
}

function entryDate(date) {
  const time = make('time', date.split('-').reverse().join('/'), 'entry-date');
  time.dateTime = date;
  return time;
}

function entryInfo(entry) {
  const info = make('span', '', 'entry');
  const identity = make('span', '', 'identity');
  identity.append(make('span', entry.description, 'entry-name'), entryDate(entry.date));
  info.append(identity, make('span', money.format(entry.cents / 100), 'amount'));
  return info;
}

function statusBadge(status) {
  const tones = { Confirmado: 'green', 'Sugestão': 'blue', 'Ambíguo': 'amber', 'Sem par': 'gray' };
  return make('span', status === 'Ambíguo' ? 'A decidir' : status, `status ${tones[status]}`);
}

function detailContent({ entry, candidates, status }) {
  const view = make('div', '', 'detail-content');
  const matched = confirmed.get(entry.id);
  if (matched) {
    const linked = make('div', '', 'linked');
    const ids = Array.isArray(matched) ? matched : [matched];
    linked.append(make('h3', `Vínculo confirmado · ${ids.length} lançamento(s)`), ...ids.map(id => entryInfo(ledger.find(item => item.id === id))).filter(Boolean));
    const undo = make('button', 'Desfazer vínculo', 'text-button detail-action');
    undo.type = 'button';
    undo.addEventListener('click', () => {
      confirmed.delete(entry.id);
      reasons.delete(entry.id);
      render(true);
    });
    view.append(linked, undo);
  } else if (candidates.length) {
    const choices = make('fieldset');
    choices.append(make('legend', candidates.length === 1 ? 'Lançamento sugerido' : 'Escolha um lançamento'));
    for (const candidate of candidates) {
      const choice = make('label', '', 'choice');
      const input = make('input');
      input.type = 'checkbox';
      input.name = 'candidate';
      input.value = candidate.id;
      input.checked = status === 'Sugestão';
      choice.append(input, entryInfo(candidate));
      choices.append(choice);
    }
    const confirm = make('button', 'Confirmar vínculo', 'primary detail-action');
    confirm.type = 'button';
    confirm.disabled = status === 'Ambíguo';
    choices.addEventListener('change', () => { confirm.disabled = false; });
    const reason = make('label', 'Motivo (opcional)', 'reason-field');
    const reasonInput = make('input'); reasonInput.type='text'; reasonInput.maxLength=160; reasonInput.placeholder='Ex.: conferido no comprovante'; reason.append(reasonInput);
    const groupToggle=make('p','Marque um ou mais lançamentos. O total selecionado precisa ser igual ao valor do extrato.','group-help');
    confirm.addEventListener('click', () => {
      const selected = [...choices.querySelectorAll('input:checked')];
      if (!selected.length) return;
      if (selected.length > 1 && selected.reduce((sum,x)=>sum+ledger.find(y=>y.id===x.value).cents,0)!==entry.cents) { groupToggle.textContent='A soma selecionada precisa ser exatamente igual ao valor do extrato.'; groupToggle.classList.add('validation-error'); return; }
      confirmed.set(entry.id, selected.length===1 ? selected[0].value : selected.map(x=>x.value));
      corrections.delete(entry.id);
      if (reasonInput.value.trim()) reasons.set(entry.id, reasonInput.value.trim());
      render(true);
    });
    view.append(choices, groupToggle, reason, confirm);
  } else {
    view.append(make('p', 'Nenhum lançamento correspondente.', 'empty'));
  }

  if (!matched) {
    const edit=make('details','','edit-entry'); edit.append(make('summary','Corrigir dados importados'));
    const form=make('form','','edit-form');
    for(const [name,label,type,value] of [['description','Descrição','text',entry.description],['date','Data','date',entry.date],['cents','Valor em centavos','number',entry.cents]]) { const l=make('label',label); const i=make('input'); i.name=name;i.type=type;i.value=value;l.append(i);form.append(l); }
    const why=make('label','Por que corrigir?'); const input=make('input'); input.required=true; input.maxLength=160; why.append(input);form.append(why);
    const save=make('button','Aplicar correção','text-button');save.type='submit';form.append(save);
    form.addEventListener('submit',event=>{event.preventDefault(); const data=new FormData(form); const amount=Number(data.get('cents')); const date=String(data.get('date')); if(!Number.isSafeInteger(amount)||amount===0||!/^\d{4}-\d\d-\d\d$/.test(date)||!input.value.trim())return; Object.assign(entry,{description:String(data.get('description')).trim()||entry.description,date,day:Date.parse(date)/86_400_000,cents:amount}); corrections.set(entry.id,input.value.trim()); render(true); });
    edit.append(form); view.append(edit);
  }

  return view;
}

function showDetail(row) {
  closingAnimation = undefined;
  detailPanel.classList.remove('is-closing');
  detailPanel.inert = false;
  reviewLayout.classList.toggle('has-selection', Boolean(row));
  detailPanel.hidden = !row;
  positionDetail();
  if (!row) return;

  detailTitle.textContent = row.entry.description;
  detailMeta.replaceChildren(
    make('p', money.format(row.entry.cents / 100), 'detail-amount'),
    entryDate(row.entry.date),
    statusBadge(row.status),
  );
  detailBody.replaceChildren(detailContent(row));
}

function closeDetail(button) {
  if (detailPanel.contains(document.activeElement)) button.focus({ preventScroll: true });
  detailPanel.inert = true;
  detailPanel.classList.add('is-closing');
  const animation = detailPanel.getAnimations().find(item => item.animationName === 'detail-slide-out' ||
    item.animationName === 'detail-collapse');
  if (!animation) {
    showDetail();
    return;
  }

  closingAnimation = animation;
  const finish = () => {
    if (closingAnimation === animation) showDetail();
  };
  animation.finished.then(finish, finish);
}

function positionDetail() {
  if (closingAnimation) return;
  const expanded = narrowReview.matches && bankList.querySelector('[aria-expanded="true"]');
  const parent = expanded ? expanded.parentElement : reviewLayout;
  if (detailPanel.parentElement === parent) return;

  const focused = document.activeElement;
  parent.append(detailPanel);
  if (detailPanel.contains(focused)) focused.focus({ preventScroll: true });
}

narrowReview.addEventListener('change', positionDetail);

function render(restoreFocus = false) {
  const { reviews, unmatchedLedger } = reconcile(bank, ledger, confirmed);
  const reviewById = new Map(reviews.map(review => [review.entry.id, review]));
  const rows = bank.map(entry => reviewById.get(entry.id) ?? { entry, status: 'Confirmado' });
  bankList.replaceChildren(...rows.map(row => {
    const item = make('li');
    const button = make('button', '', 'transaction');
    const chevron = make('span', '', 'chevron');
    button.type = 'button';
    button.setAttribute('aria-controls', 'transaction-detail');
    chevron.setAttribute('aria-hidden', 'true');
    button.append(entryInfo(row.entry), statusBadge(row.status), chevron);

    const selected = row.entry.id === selectedId;
    button.setAttribute('aria-expanded', String(selected));
    button.addEventListener('click', event => {
      const wasSelected = row.entry.id === selectedId;
      bankList.querySelector('[aria-expanded="true"]')?.setAttribute('aria-expanded', 'false');
      selectedId = wasSelected ? undefined : row.entry.id;
      button.setAttribute('aria-expanded', String(!wasSelected));
      if (wasSelected) {
        closeDetail(button);
      } else {
        showDetail(row);
        if (!narrowReview.matches && event.detail === 0) detailTitle.focus();
      }
    });
    item.append(button);
    return item;
  }));
  showDetail(rows.find(row => row.entry.id === selectedId));
  if (restoreFocus) detailTitle.focus();
  ledgerList.replaceChildren(...unmatchedLedger.map(entry => {
    const row = make('li');
    row.append(entryInfo(entry));
    return row;
  }));
  if (!unmatchedLedger.length) ledgerList.append(make('li', 'Todos os lançamentos foram confirmados.'));
  byId('summary').textContent = `${confirmed.size} de ${bank.length} com vínculo confirmado`;
  byId('ledger-count').textContent = `(${unmatchedLedger.length})`;
  updateSummary(rows, unmatchedLedger);
  persistSession();
}

function updateSummary(rows, unmatchedLedger) {
  const totalBank = bank.reduce((sum, x) => sum + x.cents, 0);
  const totalLedger = ledger.reduce((sum, x) => sum + x.cents, 0);
  const matchedLedger = new Set(confirmed.values());
  const matchedBank = bank.filter(x => confirmed.has(x.id)).reduce((sum, x) => sum + x.cents, 0);
  const pendingBank = bank.filter(x => !confirmed.has(x.id)).reduce((sum, x) => sum + x.cents, 0);
  const host = byId('closing-summary');
  if (!host) return;
  const metric = (label, value, detail) => {
    const card = make('article', '', 'summary-card');
    card.append(make('span', label, 'summary-label'), make('strong', money.format(value / 100), 'summary-value'), make('small', detail));
    return card;
  };
  host.replaceChildren(
    metric('Extrato', totalBank, `${bank.length} transações`),
    metric('Lançamentos', totalLedger, `${ledger.length} registros`),
    metric('Confirmado', matchedBank, `${confirmed.size} vínculos · ${money.format((totalBank - totalLedger) / 100)} de diferença total`),
    metric('Pendente no extrato', pendingBank, `${rows.filter(x => x.status !== 'Confirmado').length} para revisar`),
  );
  byId('closing-status').textContent = confirmed.size === bank.length && unmatchedLedger.length === 0
    ? 'Conciliação fechada: todos os itens têm vínculo confirmado.'
    : `Ainda há ${rows.filter(x => x.status !== 'Confirmado').length} transações e ${unmatchedLedger.length} lançamentos sem confirmação.`;
}

function persistSession() {
  if (!bank.length) return;
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, bank, ledger, confirmed: [...confirmed], reasons: [...reasons], corrections: [...corrections], context: byId('context').textContent })); }
  catch { byId('save-status').textContent = 'Não foi possível salvar localmente neste navegador.'; }
}

function saveExport(format) {
  const { reviews } = reconcile(bank, ledger, confirmed);
  const rows = [
    ['tipo','data','descrição','valor','status','vínculo','motivo'],
    ...bank.map(item => { const link = confirmed.get(item.id); return ['extrato',item.date,item.description,(item.cents/100).toFixed(2),link?'Confirmado':reviews.find(r=>r.entry.id===item.id)?.status ?? 'Pendente',link?ledger.find(x=>x.id===link)?.description:'',reasons.get(item.id) ?? '']; }),
    ...ledger.filter(x => !new Set(confirmed.values()).has(x.id)).map(item => ['lançamento',item.date,item.description,(item.cents/100).toFixed(2),'Sem confirmação','','']),
  ];
  if (format === 'csv') {
    const escape = value => `"${String(value).replaceAll('"','""')}"`;
    download(new Blob(['\ufeff'+rows.map(row=>row.map(escape).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}),'conciliacao.csv');
  } else window.print();
}

function download(blob, name) { const url=URL.createObjectURL(blob); const a=make('a'); a.href=url; a.download=name; a.click(); setTimeout(()=>URL.revokeObjectURL(url),1000); }

openLedger.addEventListener('click', () => {
  ledgerDialog.showModal();
  ledgerList.scrollTop = 0;
});

function parseFile(format, contents) {
  const entries = (format === 'ofx' ? parseOfx : parseCsv)(contents);
  if (entries.length > 5000) throw new Error('Use um arquivo com até 5.000 registros.');
  if (!entries.length) throw new Error('O arquivo não tem registros.');
  return entries;
}

function compare(nextBank, nextLedger, context) {
  bank = nextBank;
  ledger = nextLedger;
  confirmed = new Map();
  reasons = new Map(); corrections = new Map();
  selectedId = undefined;
  byId('context').textContent = context;
  render();
  openStage(2);
}

byId('save-csv')?.addEventListener('click', () => saveExport('csv'));
byId('save-pdf')?.addEventListener('click', () => saveExport('pdf'));
byId('save-session')?.addEventListener('click', () => { persistSession(); byId('save-status').textContent='Salvo neste navegador. Os arquivos não saem do dispositivo.'; });
byId('resume-session')?.addEventListener('click', () => {
  try {
    const saved=JSON.parse(localStorage.getItem(STORAGE_KEY));
    if(saved?.version!==1 || !saved.bank?.length || !saved.ledger?.length) throw new Error();
    bank=saved.bank; ledger=saved.ledger; confirmed=new Map(saved.confirmed); reasons=new Map(saved.reasons??[]); corrections=new Map(saved.corrections??[]);
    byId('context').textContent=saved.context??'Sessão recuperada'; render(); openStage(2);
  } catch { byId('resume-status').textContent='Não há uma sessão válida salva neste navegador.'; }
});

function updateControls() {
  nextButton.disabled = busy || !uploads[0].file;
  compareButton.disabled = busy || uploads.some(upload => !upload.file);
  byId('back').disabled = busy;
  for (const { input, zone } of uploads) {
    input.disabled = busy;
    zone.disabled = busy;
  }
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1).replace('.', ',')} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

function setUpload(upload, files, onUpdate = updateControls) {
  const { format, input, zone, name, error } = upload;
  const file = files[0];
  let message = '';
  if (files.length > 1) {
    message = 'Escolha um arquivo por vez.';
  } else if (file && !file.name.toLowerCase().endsWith(`.${format}`)) {
    message = `Escolha um arquivo .${format}.`;
  } else if (file?.size > LIMIT) {
    message = 'O arquivo deve ter até 20 MB.';
  } else if (file?.size === 0) {
    message = 'O arquivo está vazio.';
  }

  upload.file = message ? null : file ?? null;
  upload.entries = null;
  input.value = '';
  name.textContent = upload.file ? `${upload.file.name} · ${formatBytes(upload.file.size)}` : '';
  error.textContent = message;
  zone.classList.toggle('has-file', Boolean(upload.file));
  zone.querySelector('.file-hint').hidden = Boolean(upload.file);
  zone.setAttribute('aria-invalid', String(Boolean(message)));
  zone.querySelector('.file-action').textContent =
    `${upload.file ? 'Trocar' : 'Escolher'} ${format.toUpperCase()}`;
  onUpdate();
}

function bindDropZone(upload, onUpdate = updateControls) {
  const { input, zone } = upload;
  zone.addEventListener('click', () => input.click());
  input.addEventListener('change', () => setUpload(upload, input.files, onUpdate));
  zone.addEventListener('dragover', event => {
    if (!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = busy ? 'none' : 'copy';
    zone.classList.toggle('is-dragging', !busy);
  });
  zone.addEventListener('dragleave', event => {
    if (!zone.contains(event.relatedTarget)) zone.classList.remove('is-dragging');
  });
  zone.addEventListener('drop', event => {
    event.preventDefault();
    zone.classList.remove('is-dragging');
    if (!busy && event.dataTransfer.files.length) setUpload(upload, event.dataTransfer.files, onUpdate);
  });
}

for (const upload of uploads) {
  bindDropZone(upload);
}

async function load(work) {
  busy = true;
  updateControls();
  try {
    await work();
  } catch (error) {
    const upload = uploads[stage];
    upload.error.textContent = error.message;
  } finally {
    busy = false;
    updateControls();
  }
}

async function fileText(file) {
  const bytes = await file.arrayBuffer();
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

nextButton.addEventListener('click', () => void load(async () => {
  const upload = uploads[0];
  upload.error.textContent = '';
  upload.entries ??= parseFile('ofx', await fileText(upload.file));
  openStage(1);
}));

byId('back').addEventListener('click', () => openStage(0));
byId('restart').addEventListener('click', () => {
  bank = [];
  ledger = [];
  confirmed.clear();
  selectedId = undefined;
  for (const upload of uploads) setUpload(upload, []);
  openStage(0);
});

form.addEventListener('submit', event => {
  event.preventDefault();
  if (stage !== 1 || compareButton.disabled) return;
  const [ofx, csv] = uploads;
  uploads[1].error.textContent = '';
  void load(async () => {
    const entries = parseFile('csv', await fileText(csv.file));
    compare(ofx.entries, entries, `${ofx.file.name} · ${csv.file.name}`);
  });
});

