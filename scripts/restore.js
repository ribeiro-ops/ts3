const fs = require('fs');
const path = require('path');
const arquivo = process.argv[2];
if (!arquivo) throw new Error('Uso: node scripts/restore.js caminho/do/backup.json');
const origem = path.resolve(arquivo);
const destino = path.join(__dirname, '..', 'backend', 'db.json');
const dados = JSON.parse(fs.readFileSync(origem, 'utf8'));
for (const chave of ['usuarios','pacientes','triagens','consultas','altas','estoque','movimentacoes_estoque','administracoes','auditoria']) {
  if (!Array.isArray(dados[chave])) dados[chave] = [];
}
const temporario = `${destino}.restore.tmp`;
fs.writeFileSync(temporario, JSON.stringify(dados, null, 2), { mode: 0o600 });
fs.renameSync(temporario, destino);
console.log('Backup restaurado. Faça isso somente com o servidor parado.');
