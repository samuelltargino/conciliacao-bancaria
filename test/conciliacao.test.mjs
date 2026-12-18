import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import test from 'node:test';
import { parseCsv, parseOfx, reconcile, suggestTransfers } from '../public/conciliacao.mjs';

const sample = name => readFile(new URL(`../public/exemplo.${name}`, import.meta.url), 'utf8');
const bank = parseOfx(await sample('ofx'));
const ledger = parseCsv(await sample('csv'));

test('classifica o exemplo e retira pares confirmados da revisão', () => {
  const initial = reconcile(bank, ledger);
  assert.deepEqual(initial.reviews.map(review => review.status), ['Sugestão', 'Sugestão', 'Ambíguo', 'Sem par']);
  const after = reconcile(bank, ledger, new Map([[bank[0].id, ledger[0].id]]));
  assert.equal(after.reviews.length, 3);
  assert.equal(after.unmatchedLedger.length, 4);
});

test('marca como ambíguas duas transações que disputam um único lançamento', () => {
  const second = { ...bank[0], id: 'outro' };
  const result = reconcile([bank[0], second], [ledger[0]]);
  assert.deepEqual(result.reviews.map(review => review.status), ['Ambíguo', 'Ambíguo']);
});

test('distingue entradas, saídas e datas fora da janela', () => {
  const entry = bank[0];
  const options = [
    { ...ledger[0], cents: -entry.cents },
    { ...ledger[0], day: entry.day + 3 },
  ];
  assert.equal(reconcile([entry], options).reviews[0].status, 'Sem par');
});

test('lê CSV com aspas e centavos e recusa data impossível', () => {
  const [entry] = parseCsv('data,descrição,valor\r\n2026-11-10,"Serviço, etapa ""1""","1.290,75"');
  assert.equal(entry.description, 'Serviço, etapa "1"');
  assert.equal(entry.cents, 129075);
  assert.throws(() => parseCsv('data;descrição;valor\n30/02/2026;Serviço;10'), /Data inválida/);
});

test('recusa extrato em moeda estrangeira', async () => {
  const file = await sample('ofx');
  assert.throws(() => parseOfx(file.replace('BRL', 'USD')), /reais/);
});

test('aceita vínculo agrupado e reserva todos os lançamentos vinculados', () => {
  const item = { ...bank[0], cents: 10000 };
  const parts = [{ ...ledger[0], cents: 4000 }, { ...ledger[1], cents: 6000 }];
  const result = reconcile([item], parts, new Map([[item.id, parts.map(x => x.id)]]));
  assert.equal(result.reviews.length, 0);
  assert.equal(result.unmatchedLedger.length, 0);
});

test('sugere uma tarifa pequena como candidata de saída, sem confirmar automaticamente', () => {
  const item = { ...bank[0], cents: -10000 };
  const fee = { ...ledger[0], cents: -9990, day: item.day };
  assert.equal(reconcile([item], [fee]).reviews[0].status, 'Sugestão');
  assert.equal(reconcile([item], [fee]).links.size, 0);
});

test('processa lote de cinco mil lançamentos', () => {
  const input = ['data;descrição;valor'];
  for (let i=0;i<5000;i++) input.push(`2026-11-10;Item ${i};${i+1},00`);
  assert.equal(parseCsv(input.join('\n')).length, 5000);
});

test('sugere transferência entre duas contas por valor oposto e data próxima', () => {
  const out={id:'a-1',cents:-72500,day:100}; const incoming={id:'b-1',cents:72500,day:102};
  const [pair]=suggestTransfers([out],[incoming]);
  assert.equal(pair.status,'Sugestão');
  assert.equal(pair.differenceDays,2);
});

test('não sugere transferência já confirmada e marca disputas como ambíguas', () => {
  const out={id:'a-1',cents:-5000,day:100};
  const in1={id:'b-1',cents:5000,day:100}; const in2={id:'b-2',cents:5000,day:101};
  assert.deepEqual(suggestTransfers([out],[in1,in2]).map(x=>x.status),['Ambíguo','Ambíguo']);
  assert.equal(suggestTransfers([out],[in1],new Map([[out.id,in1.id]])).length,0);
});

test('a interface oferece fluxo dedicado, dois OFX e confirmação explícita de cada par', async () => {
  const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
  const app=await readFile(new URL('../public/app.mjs',import.meta.url),'utf8');
  assert.match(html,/id="transfer-a" type="file" accept="\.ofx"/);
  assert.match(html,/id="transfer-b" type="file" accept="\.ofx"/);
  assert.match(app,/confirmTransfers|confirmedTransfers/);
  assert.match(app,/Confirmar este par/);
});
