# ARCHITECTURE — MaintenX v0.2.0

## Visão geral

Aplicação monolítica estática, monousuário e offline. Nenhum processo servidor, nenhuma rede obrigatória. Três camadas lógicas em módulos IIFE sobre o namespace global `MX`:

1. **Núcleo** — `core.js` (utils puros, barramento de eventos), `validation.js`, `storage.js` (localStorage + transações), `seed.js` (dados demo), `metrics.js` (indicadores puros).
2. **Domínio** — `menya.js` (regras), `alerts.js` (central).
3. **Interface** — `ui.js` (modal/toast/empty), `charts.js` (SVG), um módulo por tela e `router.js` (shell + hash routing).

## Fluxo de dados

```
usuário → formulário → validation → Store.tx(mutator) → localStorage
                                   ↘ falha → rollback + toast de erro
                     sucesso → emit('data') → router.updateBadges + telas recalculam
```

Toda escrita é transacional: o banco é clonado (JSON), mutado em memória e gravado; em qualquer falha de gravação (cota, modo privado) o clone anterior é restaurado e o usuário vê o erro — nunca um sucesso falso. Indicadores, alertas e recomendações **não são armazenados**: são recalculados a cada render a partir dos registros.

## Modelo de dados (schema 1)

| Coleção | Campos principais |
|---|---|
| `equipment` | id, code (único), name, category, maker, model, serial, location, sector, installDate, hours, state, criticality, demo |
| `technicians` | id, name, specialty, availability, demo |
| `orders` | id, title, description, equipmentId→, technicianId→, planId→ (quando gerada), openedAt, dueDate, completedAt, type, priority, status, costEstimate, costActual, durationHours, history[], demo |
| `plans` | id, equipmentId→, task, frequencyType(dias/horas), frequencyValue, lastDone, nextDue, checklist[], history[], active, demo |
| `parts` | id, code (único), name, unit, qty, min, unitPrice, location, demo |
| `movements` | id, partId→, type(entrada/saida/ajuste), qty, reason, orderId→, date, unitPrice, totalCost, demo |
| `counters` | { equipmentId: [{date, hours, demo}] } — leituras de horas de operação |
| `settings` | empresa, unidade, tema, formatoData, moeda, tech{limites da Menya} |
| `meta` | schema, seq (geradores de id), createdAt, updatedAt |

IDs são sequenciais por prefixo (`OS-0001`). Integridade referencial é protegida na camada de aplicação: equipamento com ordens/planos não é excluído; técnico com ordens não é excluído; ordem com movimentações de estoque não é excluída; part com movimentações não é excluída.

## Decisões de projeto

- **ES5 + IIFE + scripts clássicos com `defer`**: execução garantida via `file://` sem bundler nem módulos ES.
- **Sem innerHTML com dados do usuário**: componentes construídos via `createElement`/`textContent`; `esc()` só para casos de atributo.
- **SVG próprio para gráficos**: barras, linha/área e rosca em `charts.js`, com `<title>` para acessibilidade.
- **Recálculo em vez de cache de indicadores**: elimina estado inconsistente ao custo de recomputar (bases pequenas, imperceptível).
- **Demo marcada**: cada registro demo carrega `demo: true` e a remoção é por flag, garantindo que a demo nunca reapareça sem pedido.

## Extensão prevista (v0.3+)

Migração de esquema pronta em `storage.js#migrate` (incrementar `meta.schema` e transformar). QR Code via `BarcodeDetector` sem dependências; importação CSV; opcionalmente um adaptador de sincronização por arquivo.
