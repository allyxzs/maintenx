# STATUS — MaintenX v0.2.0 (26/11/2026)

## Funcionalidades implementadas

| # | Funcionalidade | Módulo | Verificação |
|---|---|---|---|
| 1 | Abrir index.html direto (file://) | shell | scripts clássicos com defer, sem fetch local |
| 2 | Navegação entre 11 telas | router.js | hash routing + menu acessível |
| 3 | Cadastrar/editar equipamento | equipment.js | validação + unicidade de código |
| 4 | Cadastrar/editar técnico | technicians.js | validação |
| 5 | Criar ordem associada a equipamento | orders.js | grava em transação e persiste |
| 6 | Alterar status com fluxo validado | orders.js | transições U.FLOW + kanban D&D |
| 7 | Registrar custos e tempo | orders.js | campos validados no formulário |
| 8 | Indicadores recalculados automaticamente | metrics/dashboard | evento data → re-render |
| 9 | Cadastrar peças e movimentar estoque | inventory.js | transação, saldo nunca negativo |
| 10 | Criar plano preventivo | preventive.js | dias ou horas + checklist |
| 11 | Alertas gerados dos registros | alerts.js | 6 categorias, recalculados a cada mudança |
| 12 | Recomendações reais da Menya | menya.js | 7 regras com evidências e limites |
| 13 | Assistente Menya (perguntas) | views/menya.ask | palavras-chave + respostas calculadas |
| 14 | Exportar relatórios (CSV/JSON/impressão) | reports.js | 8 relatórios |
| 15 | Exportar/importar backup validado | storage/settings | schema check + confirmação |
| 16 | Persistência após recarregar | storage.js | localStorage v1 transacional |
| 17 | Tema claro/escuro/auto | themes.css + Theme.apply | salvo em settings |
| 18 | Uso em mobile | responsive.css | sidebar retrátil, grades fluidas |
| 19 | Página de testes sem dependências | tests/ | runner próprio, banco em memória |
| 20 | Funcionamento offline | geral | zero chamadas obrigatórias de rede |

## Funcionalidades parciais

- **Kanban por arrastar e soltar**: implementado como conveniência sobre a movimentação por botões (caminho acessível); em alguns navegadores/webviews o DnD pode variar — os botões garantem a função.
- **Preventivas por horas de operação**: planos por horas são aceitos e executáveis, mas a previsão do próximo vencimento por horas fica sem data quando não há leituras de contador suficientes (exibido como "por horas").
- **Custo agregado**: contabiliza custos das ordens + saídas de peças por OS; não separa mão de obra/terceiros por tipo de custo (estrutura do schema já reserva campos).

## Funcionalidades não implementadas (fora do escopo v0.2.0)

- Anexos/fotos por ordem de serviço e por inspeção.
- QR Code com câmera (requer `BarcodeDetector`/stream de vídeo — planejado para v0.3).
- Multiusuário, autenticação, permissões e sincronização entre dispositivos.
- Integração com sensores/CLP/OPC-UA e manutenção preditiva.
- Calendário visual mensal de preventivas (hoje a leitura é por tabela de situação).
- Notificações push/por e-mail (a central de alertas é in-app).

## Testes

- **Escritos**: 15 testes de domínio em `tests/test-runner.js` (validação, ordens, estoque, MTTR, MTBF, disponibilidade, recorrência da Menya, atrasos, alerta de estoque, CSV, backup, duplicidade).
- **Executados**: não houve execução automatizada nesta sessão (o ambiente de autoria não executa JavaScript); a execução real acontece ao abrir `tests/index.html` no navegador, que mostra o resultado real por teste.
