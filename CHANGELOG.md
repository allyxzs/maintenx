# CHANGELOG — MaintenX

## v0.3.0 — Preventivas por horas, agenda e importação CSV (14/12/2026)

### Adicionado
- **Preventivas por horas de verdade**: a última execução registra a base do contador (`lastDoneHours`); o vencimento é calculado das horas acumuladas do equipamento (vencida / próxima ≤10% / em dia). Plano antigo sem base aparece como "sem base" até ser executado — a migração não inventa vencimento. Menya, alertas e relatório enxergam o vencimento por horas.
- **Agenda preventiva**: vencidas + próximos 30 dias (e planos por horas próximos do limite), ordenada por urgência.
- **Importação CSV** de equipamentos e peças: separador `;` ou `,`, aspas, BOM, números pt-BR (`1.500,50`), datas `DD/MM/AAAA`, prévia com erros por linha e duplicados ignorados; saldo importado gera movimentação de entrada.
- Esquema de dados **v2** com migração automática da v1; backup aceita esquema 1 ou 2.
- `make verify` + CI: sintaxe de todos os JS e a suíte de domínio no Node (29 testes, eram 14).

### Corrigido (reproduzido antes da correção)
- Data impossível (31/02) era aceita e virava 03/03; agora é rejeitada em todo o sistema.
- Número pt-BR `1.500,50` era recusado e `1.500` valia 1,5; hexadecimal (`0x10`) era aceito como 16.
- Duração negativa de OS passava na validação (campo conferido com o nome errado); conclusão anterior à abertura também.
- Edição de OS furava o fluxo de status (concluída → aberta direto); agora só oferece transições permitidas, como o Kanban.
- Backup importado era validado só na superfície: estado inválido quebrava a Menya, saldo negativo e vínculos quebrados entravam. Validação profunda agora.
- ID novo podia colidir com existente se a sequência viesse zerada de um backup.
- CSV exportado não neutralizava fórmula com espaços à frente (` =2+2`) e marcava `-5` como texto.
- Menya agrupava 3 falhas quaisquer como "recorrente: falha", contava OS canceladas no excesso de manutenção, não entendia "quais peças estão baixas?" e a tolerância de estoque estava deslocada em 1.
- Custo do período transformava custo real 0 de OS concluída em estimativa e podia gerar "mão de obra" negativa; definição refeita e documentada.
- Demo: prazos futuros de OS planejadas eram gravados no passado (5 "atrasadas" falsas; são 2).
- Limites da Menya em Configurações ignoravam o valor máximo; data/hora do histórico misturava fuso UTC com hora local.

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
