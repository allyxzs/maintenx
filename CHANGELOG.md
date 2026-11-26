# CHANGELOG — MaintenX

## v0.2.0 — MVP funcional (26/11/2026)

A v0.1.0 era um protótipo visual: o botão "Nova ordem" apenas fechava o modal e exibia "Ordem criada" sem gravar nada; indicadores, alertas e a leitura da Menya eram textos fixos. Esta versão substitui a fachada por uma aplicação real, 100% local.

### Adicionado
- Camada de persistência própria (`storage.js`): esquema versionado, transações com rollback, detecção/arquivamento de dados corrompidos, backup/importação validada.
- Validação central de todas as entidades (`validation.js`).
- Motor de indicadores (`metrics.js`): MTTR, MTBF, disponibilidade, taxa preventiva, custos, séries mensais, top falhas, ordens atrasadas — com "Dados insuficientes" quando não há base.
- Módulo de ordens de serviço completo: CRUD real, fluxo de status validado, tabela e Kanban (com arrastar e soltar opcional), histórico de alterações, custos e horas, exportação CSV.
- Módulo de equipamentos: CRUD, criticidade, estados, ficha técnica, leituras de horas (contadores) e bloqueio de exclusão com vínculos.
- Módulo de preventivas: planos por dias/horas, vencimento calculado, checklist de execução, geração de OS com prevenção de duplicidade.
- Módulo de estoque: peças, movimentações entrada/saída/ajuste transacionais (saldo negativo impossível), vínculo com OS, histórico, CSV.
- Módulo de equipe: técnicos, disponibilidade, carga e duração média por pessoa.
- Menya funcional: motor de regras configuráveis (recorrência, excesso, custos, atrasos, críticos, preventivas vencidas, estoque) com evidências, período, regra e limitação por recomendação.
- Assistente Menya: perguntas por palavras-chave respondidas com consultas calculadas.
- Central de alertas dinâmica com categorias, lido/não lido, histórico e navegação.
- Relatórios (8 tipos) com filtros, CSV, JSON e impressão/PDF nativos.
- Configurações: identidade, tema claro/escuro/auto, formatos, moeda, limites da Menya, backup, demonstração e limpeza.
- Dados demonstrativos explícitos (`demo: true`), carregáveis e removíveis — nunca recriados automaticamente após remoção.
- Página de testes (`tests/index.html`) com 15 testes de domínio sobre banco em memória.
- Documentação: README, ARCHITECTURE, SECURITY, STATUS, DELIVERY_REPORT.

### Corrigido (em relação ao protótipo v0.1.0)
- "Ordem criada" deixou de ser mensagem falsa: a ordem agora é gravada de verdade e persiste após recarregar.
- Indicadores, alertas e painel da Menya passaram a ser calculados dos registros.
- Navegação por âncoras estáticas virou roteamento real com 11 telas.

### Segurança
- Sem `eval`/`new Function`; DOM dinâmico via `textContent`/`createElement`; esc de atributos; CSV com neutralização de fórmulas; validação de backup importado; sem credenciais ou chamadas externas.

### Nota de empacotamento
- O arquivo `js/utils.js` original desta entrega ficou corrompido em disco (bytes NUL) e foi substituído integralmente por `js/core.js`, com o mesmo conteúdo funcional. `js/utils.js` remanescente no diretório deve ser excluído antes da publicação; o carregamento do `index.html` não o referencia.
