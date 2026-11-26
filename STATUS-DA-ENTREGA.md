# Projeto Sentinela — status desta entrega

## Ajustes desta versão
- Prescrição médica aceita múltiplos medicamentos selecionados na página do Médico.
- A prescrição fica vinculada à consulta e ao paciente.
- A página Medicações apresenta consultas com prescrição e restringe a seleção aos medicamentos prescritos que estejam cadastrados na categoria Medicamentos do Almoxarifado, com saldo positivo e validade não vencida.
- O backend valida novamente a prescrição, paciente, consulta, alergia registrada, disponibilidade e saldo antes de registrar administração.
- Administração confirmada gera baixa do saldo e movimentação de saída; não administração não baixa estoque.
- CRUD administrativo recebeu edição de nome/perfil/senha e ativação/desativação, além de criação e exclusão. A conta principal `adm` não pode ser excluída ou desativada.
- Senhas de novos usuários são armazenadas com scrypt; contas antigas em texto simples são migradas ao realizar login válido.

## Como executar
- Build command no Render: `npm install`
- Start command: `npm start`
- Health check: `/health`

## Contas de demonstração
- adm / 123
- medicacoes / 123
- atendimento / 123
- triagem / 123
- medico / 123

## Limitações conhecidas — não usar em atendimento real
- O projeto é acadêmico e deve usar somente dados fictícios.
- A autorização administrativa usa um cabeçalho simples enviado pelo navegador; não equivale a autenticação segura de produção.
- A baixa de estoque utiliza o saldo total do item. Rastreabilidade completa por lote e baixa FEFO ainda não estão implementadas.
- A tela de prescrição permite múltiplos medicamentos, mas dose, via, frequência e duração ainda não são mantidas individualmente para cada medicamento prescrito.
- A prevenção de duplicidade considera uma administração por medicamento por consulta; não é um agendamento de doses recorrentes.
- O sistema de classificação de risco é simplificado e não representa protocolo Manchester validado.
- O filesystem do Render Free é efêmero: dados JSON podem ser perdidos em reinicializações, redeploys ou suspensão. Faça backups e não trate a persistência como garantida.

## Validação realizada nesta entrega
- `node --check` no backend.
- `node --check` nos scripts JavaScript inline das páginas HTML.
- Integridade do ZIP verificada com `unzip -t`.
- Os testes de integração com Express não foram executados neste ambiente porque a instalação das dependências npm excedeu o tempo disponível. Execute `npm install` e `npm test` após baixar, antes da apresentação.
