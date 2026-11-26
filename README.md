# Projeto Sentinela — Sistema Hospitalar (versão de trabalho)

Aplicação acadêmica de simulação de fluxo hospitalar com HTML/CSS/JavaScript, Node.js, Express e armazenamento JSON.

## Requisitos
- Node.js 18 ou superior (recomendado LTS).
- npm.

## Instalação e execução
```bash
npm install
npm start
```
Acesse `http://localhost:3000`.

## Contas atualmente presentes no banco entregue
O sistema disponibiliza estas contas de demonstração, todas com senha inicial `123`:
- Administrador: `adm` / `123`
- Medicações: `medicacoes` / `123`
- Triagem: `triagem` / `123`
- Médico: `medico` / `123`
- Atendimento: `atendimento` / `123`

Se o banco JSON já existir no Render, o backend acrescenta automaticamente apenas as contas `adm` e `medicacoes` que estiverem faltando, sem apagar os demais usuários ou registros. No primeiro login bem-sucedido, a senha legada é migrada para hash scrypt e o campo em texto puro é removido do JSON. Não use dados reais de pacientes.

## Testes automatizados
```bash
npm test
```
O teste usa um banco temporário isolado e não altera `backend/db.json`.

## Backup e restauração
Antes de atualizar o código ou reiniciar/alterar a implantação:
```bash
npm run backup
```
O backup é criado na pasta `backups/`. Para restaurar com o servidor parado:
```bash
node scripts/restore.js backups/ARQUIVO-DO-BACKUP.json
```
Não publique backups com dados pessoais. A pasta `backups/` deve permanecer fora do Git.

## Render Free — limitação importante
O sistema mantém a decisão de usar `backend/db.json` no filesystem local do serviço. No Render Free, esse filesystem é efêmero: redeploys, reinicializações ou suspensão podem apagar os dados. O backup manual reduz o risco, mas não torna a persistência garantida. Para dados que não podem ser perdidos, esta implantação não é adequada sem armazenamento persistente externo ou plano com disco persistente.

## Módulos e APIs
- Atendimento: `POST /atendimento`, `GET /pacientes`, `GET /pacientes/:id`.
- Triagem: `POST /triagem`, `GET /triagens`.
- Consulta: `POST /consulta`, `GET /consulta`, `GET /consulta/:pacienteId`.
- Alta: `POST /alta`, `GET /altas`.
- TV: `POST /tv/chamar`, `GET /tv/chamada`.
- Almoxarifado: `GET/POST /estoque`, `PUT/DELETE /estoque/:id`, `POST /estoque/:id/movimentacoes`, `GET /movimentacoes-estoque`.
- Medicações: `GET /medicacoes`, `GET /lista-medicacoes`, `GET/POST /administracoes`. A lista de seleção considera apenas itens da categoria Medicamentos com saldo positivo e validade não vencida. A administração confirmada realiza baixa automática do estoque; não administrado não baixa.
- Diagnóstico: `GET /health`.

## Estado e segurança — leia antes de publicar
Esta entrega é uma evolução de um protótipo acadêmico e **não deve ser usada para atendimento clínico real**. Embora tenham sido adicionados hash de senha para contas migradas, escrita atômica do JSON, validações e rotas de estoque/administração, o sistema ainda não possui autenticação por sessão/token aplicada a todas as rotas, autorização por perfil, proteção CSRF, rate limiting, política de CORS restrita nem auditoria completa de todas as operações. Algumas rotas continuam acessíveis sem autenticação. O painel administrativo possui operações básicas de criação e exclusão de usuários, identificadas por um cabeçalho simples de perfil; isso é apenas um controle para demonstração escolar e pode ser contornado por alguém que conheça as chamadas HTTP. Não publique o sistema para acesso público com informações sensíveis.

A classificação de risco existente é simplificada e não equivale ao Protocolo Manchester oficial nem substitui avaliação profissional. Alertas de alergia são verificações textuais limitadas, não uma validação farmacológica.

## Arquivos importantes
- `backend/server.js`: API Express.
- `backend/db.json`: banco JSON.
- `frontend/`: páginas e CSS.
- `scripts/backup.js` e `scripts/restore.js`: cópia e restauração.
- `test/smoke.js`: testes de fumaça de integração.

## Navegação e acesso às páginas

Após entrar com uma das contas de demonstração cadastradas em `backend/db.json`, o sistema abre o Dashboard. A barra inferior permite navegar entre Dashboard, Atendimento, Triagem, Painel médico, Medicações, Almoxarifado, Altas e TV. Todas essas páginas verificam se existe um login salvo no navegador e redirecionam para `index.html` quando não existe. O botão **Sair** encerra esse acesso local.

Este controle é simples e adequado à demonstração escolar: ele organiza o fluxo de navegação no navegador, mas não representa autenticação/autorização de produção nem bloqueia diretamente chamadas à API.

Contas iniciais do banco de demonstração:
- Administrador: `adm` / `123`
- Medicações: `medicacoes` / `123`
- Triagem: `triagem` / `123`
- Médico: `medico` / `123`
- Atendimento: `atendimento` / `123`

Nesta versão, todas as contas conseguem navegar por todos os setores após o login; o tipo identifica a conta, mas não restringe as páginas.
