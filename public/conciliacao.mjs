const DAY = 86_400_000;
const WINDOW_DAYS = 2;

function dateValue(value) {
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? value
    : value.replace(/^(\d{2})\/(\d{2})\/(\d{4})$/, '$3-$2-$1');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) throw new Error('Data inválida.');
  const time = Date.parse(iso);
  if (!Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== iso) {
    throw new Error('Data inválida.');
  }
  return { date: iso, day: time / DAY };
}

function amountValue(value) {
  let decimal = value.trim();
  if (/^[+-]?\d{1,3}(\.\d{3})+,\d{1,2}$/.test(decimal)) {
    decimal = decimal.replaceAll('.', '');
  }
  const parts = /^([+-]?)(\d+)(?:[.,](\d{1,2}))?$/.exec(decimal);
  if (!parts) throw new Error('Valor inválido.');
  const cents = Number(parts[2] + (parts[3] ?? '').padEnd(2, '0'));
  if (!Number.isSafeInteger(cents) || cents === 0) throw new Error('Valor inválido.');
  return parts[1] === '-' ? -cents : cents;
}

function csvRows(text, separator) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  let closed = false;
  for (let i = 0; i <= text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char === undefined) throw new Error('Aspas abertas no CSV.');
      if (char === '"' && text[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (char === '"') {
        quoted = false;
        closed = true;
      } else {
        field += char;
      }
      continue;
    }
    if (char === '"' && !field && !closed) {
      quoted = true;
    } else if (char === separator || char === '\r' || char === '\n' || char === undefined) {
      row.push(field.trim());
      field = '';
      closed = false;
      if (char !== separator) {
        if (row.some(Boolean)) rows.push(row);
        row = [];
        if (char === '\r' && text[i + 1] === '\n') i += 1;
      }
    } else if (closed && /[ \t]/.test(char)) {
      continue;
    } else if (closed || char === '"') {
      throw new Error('Aspas inválidas no CSV.');
    } else {
      field += char;
    }
  }
  return rows;
}

export function parseCsv(text) {
  const content = text.replace(/^\uFEFF/, '').trimStart();
  const separator = content.split(/\r?\n/, 1)[0].includes(';') ? ';' : ',';
  const [header = [], ...rows] = csvRows(content, separator);
  const keys = header.map(value => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase());
  const columns = ['data', 'descricao', 'valor'].map(key => keys.indexOf(key));
  if (columns.includes(-1) || new Set(keys).size !== keys.length) {
    throw new Error('O CSV precisa das colunas data, descrição e valor.');
  }
  if (!rows.length) throw new Error('O CSV não contém lançamentos.');
  return rows.map((row, index) => {
    try {
      const [date, description, amount] = columns.map(column => row[column]);
      if (row.length !== header.length || !description) throw new Error('Confira as colunas e a descrição.');
      return { id: `csv-${index}`, ...dateValue(date), description, cents: amountValue(amount) };
    } catch (error) {
      throw new Error(`Lançamento ${index + 1} do CSV. ${error.message}`);
    }
  });
}

function ofxField(block, tag) {
  return block.match(new RegExp(`<${tag}>\\s*([^<\\r\\n]+)`, 'i'))?.[1].trim() ?? '';
}

function decodeEntities(value) {
  const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
  return value.replace(/&(amp|lt|gt|quot|apos);/g, (_, name) => entities[name]);
}

export function parseOfx(text) {
  if (!/<OFX(?:\s[^>]*)?>/i.test(text)) throw new Error('O arquivo não é um extrato OFX.');
  const statements = [...text.matchAll(/<(?:BANKTRANLIST)\b[^>]*>([\s\S]*?)<\/BANKTRANLIST\s*>/gi)];
  if (statements.length !== 1) throw new Error('Selecione um OFX com um extrato de uma única conta.');
  const currency = ofxField(text, 'CURDEF');
  if (currency && currency.toUpperCase() !== 'BRL') throw new Error('Selecione um extrato em reais.');
  const statement = statements[0][1];
  const entries = [...statement.matchAll(/<STMTTRN\b[^>]*>([\s\S]*?)<\/STMTTRN\s*>/gi)];
  const opened = statement.match(/<STMTTRN\b[^>]*>/gi)?.length ?? 0;
  if (!entries.length || entries.length !== opened) throw new Error('O OFX está vazio ou tem transações incompletas.');
  const seen = new Set();
  return entries.map(([, block], index) => {
    try {
      const reference = ofxField(block, 'FITID');
      if (reference && seen.has(reference)) throw new Error('Identificador de transação repetido.');
      if (reference) seen.add(reference);
      const date = ofxField(block, 'DTPOSTED').match(/^(\d{4})(\d{2})(\d{2})/)?.slice(1).join('-') ?? '';
      const description = decodeEntities(ofxField(block, 'NAME') || ofxField(block, 'MEMO')) || 'Sem descrição';
      return { id: `ofx-${index}`, ...dateValue(date), description, cents: amountValue(ofxField(block, 'TRNAMT')) };
    } catch (error) {
      throw new Error(`Transação ${index + 1} do OFX. ${error.message}`);
    }
  });
}

export function reconcile(bank, ledger, confirmed = new Map()) {
  const links = new Map([...confirmed].map(([id, value]) => [id, Array.isArray(value) ? value : [value]]));
  const used = new Set([...links.values()].flat());
  const ledgerByAmount = new Map();
  for (const entry of ledger) {
    if (used.has(entry.id)) continue;
    const group = ledgerByAmount.get(entry.cents) ?? [];
    group.push(entry);
    ledgerByAmount.set(entry.cents, group);
  }

  const reviews = bank.filter(entry => !links.has(entry.id)).map(entry => {
    const candidates = [...(ledgerByAmount.get(entry.cents) ?? [])]
      .concat(ledger.filter(candidate => !used.has(candidate.id) && entry.cents < 0 && candidate.cents < 0 && Math.abs(entry.cents) > Math.abs(candidate.cents) && Math.abs(Math.abs(entry.cents) - Math.abs(candidate.cents)) <= 200 && Math.abs(entry.day-candidate.day)<=WINDOW_DAYS))
      .filter((candidate, index, all) => all.findIndex(other => other.id === candidate.id) === index)
      .filter(candidate => Math.abs(candidate.day - entry.day) <= WINDOW_DAYS)
      .sort((a, b) => Math.abs(a.day - entry.day) - Math.abs(b.day - entry.day) || a.day - b.day);
    return { entry, candidates };
  });

  const counts = new Map();
  for (const { candidates } of reviews) {
    for (const candidate of candidates) counts.set(candidate.id, (counts.get(candidate.id) ?? 0) + 1);
  }
  for (const review of reviews) {
    const [candidate] = review.candidates;
    review.status = !candidate ? 'Sem par'
      : review.candidates.length === 1 && counts.get(candidate.id) === 1 ? 'Sugestão'
      : 'Ambíguo';
  }
  return { reviews, unmatchedLedger: ledger.filter(entry => !used.has(entry.id)), links };
}

// Transfer review across two imported account statements. Pairing is always a suggestion;
// the caller must keep confirmation explicit because same-value opposite entries can be unrelated.
export function suggestTransfers(accountA, accountB, confirmed = new Map()) {
  const used = new Set([...confirmed.values()].flat());
  const candidates = [];
  for (const debit of accountA) for (const credit of accountB) {
    if (used.has(debit.id) || used.has(credit.id) || debit.cents >= 0 || credit.cents <= 0) continue;
    if (debit.cents + credit.cents !== 0 || Math.abs(debit.day-credit.day)>2) continue;
    candidates.push({ debit, credit, differenceDays: Math.abs(debit.day-credit.day) });
  }
  const counts = new Map();
  for (const pair of candidates) { counts.set(pair.debit.id,(counts.get(pair.debit.id)||0)+1); counts.set(pair.credit.id,(counts.get(pair.credit.id)||0)+1); }
  return candidates.map(pair => ({ ...pair, status: counts.get(pair.debit.id)===1 && counts.get(pair.credit.id)===1 ? 'Sugestão' : 'Ambíguo' }));
}
