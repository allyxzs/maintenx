<div align="center">

<img src="assets/banner.svg" alt="MaintenX v0.2.0 — sistema inteligente de gestão de manutenção industrial" width="100%" />

# MaintenX

**Sistema inteligente de gestão de manutenção industrial (CMMS).**

v0.2.0 — MVP funcional: ordens de serviço, equipamentos, preventivas, estoque, equipe, indicadores calculados, central de alertas e a Menya, um assistente operacional baseado em regras. Tudo local, no seu navegador, sem servidor e sem dependências.

[![Versão](https://img.shields.io/badge/vers%C3%A3o-0.2.0-54D69B)](CHANGELOG.md)
[![Stack](https://img.shields.io/badge/stack-HTML%20%2B%20CSS%20%2B%20JS%20puro-10251F)](#-tecnologias)
[![Dependências](https://img.shields.io/badge/depend%C3%AAncias-0-54D69B)](#)
[![Dados](https://img.shields.io/badge/dados-localStorage-2F594A)](#-persist%C3%AAncia)
[![Licença](https://img.shields.io/badge/licen%C3%A7a-MIT-a9bcb2)](LICENSE)

</div>

---

> **Aviso honesto:** as imagens abaixo são representações visuais ilustrativas da interface e dos módulos — não são capturas de tela de uma instalação real. Os números aparecem como exemplos de leitura.

![Painel do MaintenX — representação visual ilustrativa](assets/dashboard-preview.svg)

## O problema que o MaintenX resolve

Manutenção em planilhas, cadernos e WhatsApp produz sempre o mesmo resultado: manutenção esquecida vira falha inesperada, a falta de histórico dificulta o diagnóstico, peças sem controle viram compra emergencial e a ausência de indicadores produz decisões no escuro. O MaintenX centraliza equipamentos, ordens, estoque e equipe em um só lugar — e calcula, a partir dos seus próprios registros, os indicadores que dizem onde a operação está doendo.

## Funcionalidades implementadas (v0.2.0)

- **Ordens de serviço completas** — criar, editar, excluir com confirmação, pesquisar, filtrar, transições de status com fluxo validado, tabela e Kanban (botões acessíveis + arrastar e soltar), histórico de alterações, custos, horas e exportação CSV.
- **Equipamentos** — ficha técnica completa, criticidade, estado operacional, leituras de horas de operação (base do MTBF), histórico por ativo e exclusão bloqueada quando há registros vinculados.
- **Manutenção preventiva** — planos por dias ou horas, situação calculada (vencida / próxima / em dia), execução com checklist obrigatório, geração de OS com prevenção de duplicidade.
- **Estoque** — peças com mínimo, movimentações entrada/saída/ajuste dentro de transação (saldo negativo é impossível), consumo vinculado a OS, histórico e CSV.
- **Equipe técnica** — cadastro, disponibilidade, carga de trabalho e duração média por técnico, calculados dos registros (sem autenticação fictícia).
- **Dashboard executivo** — disponibilidade, MTTR, MTBF, custos, ordens abertas/atrasadas/concluídas, críticos, taxa preventiva, gráficos SVG de falhas, custos e prioridades, filtro por período — tudo recalculado após cada alteração.
- **Central de alertas** — gerada dos dados (atrasos, estoque, planos vencidos, equipamentos indisponíveis, recomendações), com categorias, leitura, histórico e navegação ao registro.
- **Menya Intelligence** — motor local de regras e estatística descritiva: falhas recorrentes, excesso de manutenção, aumento de custos, atrasos, críticos, preventivas vencidas e estoque baixo. Cada recomendação mostra evidências, período, regra acionada, recomendação e limitações. Limites configuráveis.
- **Assistente Menya** — perguntas em português respondidas com consultas calculadas (não é IA generativa).
- **Relatórios** — 8 relatórios com filtros, CSV, JSON e impressão/PDF nativos.
- **Backup** — exportação/importação JSON com validação estrutural e confirmação antes de sobrescrever.
- **Temas** — escuro (sala de controle), claro e automático, salvos nas configurações.

## Módulos

| Módulo | Estado | O que faz |
|---|---|---|
| Dashboard executivo | ✅ funcional | Indicadores calculados + gráficos SVG + filtro de período |
| Ordens de serviço | ✅ funcional | CRUD, Kanban, fluxo de status, histórico, custos, CSV |
| Equipamentos | ✅ funcional | Ficha técnica, criticidade, contadores de horas, proteção de vínculos |
| Preventivas | ✅ funcional | Planos, vencimentos calculados, checklist, geração de OS |
| Estoque | ✅ funcional | Movimentações transacionais, mínimos, histórico, CSV |
| Equipe técnica | ✅ funcional | Cadastro, disponibilidade, indicadores individuais |
| Relatórios | ✅ funcional | 8 relatórios, filtros, CSV/JSON, impressão |
| Central de alertas | ✅ funcional | Categorias, priorização, lido/não lido, histórico |
| Menya Intelligence | ✅ funcional | Regras + estatística descritiva, evidências e limites |
| Assistente Menya | ✅ funcional | Perguntas por palavras-chave com respostas calculadas |
| Configurações e backup | ✅ funcional | Tema, formatos, regras, backup, demo, limpeza |

## Arquitetura

```mermaid
flowchart LR
  subgraph UI["Interface (js)"]
    R[router.js<br>shell + hash routing] --> D[dashboard.js]
    R --> O[orders.js] & E[equipment.js] & P[preventive.js]
    R --> I[inventory.js] & T[technicians.js]
    R --> V[views.js<br>menya + alertas + chat]
    R --> RP[reports.js] & S[settings.js]
  end
  subgraph Domain["Domínio"]
    ME[metrics.js<br>MTTR · MTBF · disponibilidade]
    MA[menya.js<br>regras + estatística]
    AL[alerts.js<br>central de alertas]
  end
  subgraph Core["Núcleo"]
    ST[storage.js<br>schema v1 · transações]
    VA[validation.js]
    CO[core.js<br>utils · CSV · eventos]
    SE[seed.js<br>dados demo]
  end
  UI --> Domain --> Core
  ST --> LS[("localStorage<br>maintenx.v1")]
```

O fluxo é sempre o mesmo: um módulo de interface valida a entrada (validation.js), executa uma **transação** no storage.js (que grava ou reverte), emite um evento `data` e as telas afetadas recalculam — indicadores, alertas e recomendações nunca ficam defasados.

## Tecnologias

HTML5, CSS3 e JavaScript (ES5+ para máxima compatibilidade), SVG nativo para gráficos e diagramas, localStorage, Blob/URL e Intl para formatação. **Zero dependências, zero build, zero servidor.** As fontes Space Grotesk e DM Sans são opcionais (Google Fonts); sem internet, o sistema usa alternativas locais do sistema.

## Utilização local

```bash
# basta abrir o arquivo — não há build nem instalação
index.html            # duplo clique, ou arraste para o navegador
tests/index.html      # página de testes do domínio
```

No primeiro acesso, o sistema sugere carregar os **dados demonstrativos** (marcados como demo, removíveis a qualquer momento em Configurações). Recomenda-se Firefox, Chrome ou Edge atualizados.

## Persistência

Os dados vivem no `localStorage` sob a chave `maintenx.v1`, com esquema versionado (`meta.schema`). Toda escrita passa por transação: se o armazenamento falhar (cota, modo privado), a operação é revertida e o usuário é avisado — nunca há "salvo com sucesso" falso. Dados corrompidos são arquivados (chave `.corrupt.<timestamp>`) e o sistema recomeça limpo.

**Limitações do localStorage, assumidas e documentadas:** os dados não sincronizam entre dispositivos ou navegadores; limpar os dados do site apaga tudo; não há proteção contra acesso local ao computador; a cota é limitada (~5 MB). Use a exportação de backup com frequência — ela gera um JSON validável e reimportável.

## Fórmulas dos indicadores

| Indicador | Fórmula | Observação |
|---|---|---|
| MTTR | Σ duração das corretivas concluídas ÷ nº de corretivas concluídas | Somente ordens com duração registrada |
| MTBF | horas de operação no período ÷ nº de falhas no período | Falhas = corretivas concluídas; horas vêm das leituras de contador |
| Disponibilidade | MTBF ÷ (MTBF + MTTR) × 100 | Requer MTBF e MTTR calculáveis |
| Taxa preventiva | preventivas concluídas ÷ total concluído × 100 | No período |
| Custo | estimado ou real das ordens + consumo de peças | Canceladas não contam |

Quando não há dados suficientes, os cartões exibem **"Dados insuficientes"** — o sistema nunca inventa números.

## Como funciona a Menya

A Menya é um **motor de análise baseado em regras e estatística descritiva**, executado inteiramente no navegador — sem rede, sem API, sem modelo generativo. Um exemplo real da regra de recorrência: se um equipamento acumula **3 ou mais corretivas com o mesmo tema (ex.: superaquecimento) em 45 dias**, a Menya gera uma recomendação de investigação com a lista de ordens como evidência. Os limiares (3 falhas, 45 dias, fator de custo 1,5×, etc.) são configuráveis em Configurações. Cada recomendação carrega título, descrição, severidade, equipamento, evidências, período, regra, recomendação e **limitação declarada** — e a Menya não promete previsão de falha nem diagnóstico certificado.

## Testes

Abra `tests/index.html`: 15 testes de domínio escritos em JavaScript puro (ordens, validação, estoque, MTTR, MTBF, disponibilidade, regras da Menya, alertas, CSV, backup, duplicidade), executados sobre um banco **em memória** — o localStorage real nunca é tocado. A página mostra aprovados/falhados por teste; o resultado exibido é o da sua execução real no seu navegador.

## Estrutura

```text
MaintenX-v0.2.0/
├── index.html
├── css/            themes · components · responsive
├── js/             core · validation · storage · metrics · seed · menya · alerts
│                   ui · charts · orders · equipment · preventive · inventory
│                   technicians · dashboard · reports · views · settings · router
├── tests/          index.html + runner (banco em memória)
├── assets/         logos, banner, preview e favicon (SVG)
└── docs            README · CHANGELOG · ARCHITECTURE · SECURITY · STATUS · DELIVERY_REPORT
```

## Limitações conhecidas

MVP **local e monousuário**: sem backend, sem autenticação, sem sincronização entre dispositivos, sem integração com sensores/CLP e sem histórico multi-anos. A Menya é descritiva — não preditiva. **Não utilize o MaintenX como única fonte para decisões industriais críticas sem validação técnica independente.**

## Roadmap

**v0.3** — leitura de QR Code por câmera (BarcodeDetector), anexos leves por ordem, calendário de preventivas. **v0.4** — importação de CSV de equipamentos/peças, gráfico de Gantt do backlog. **v1.0** — sincronização opcional via arquivo/servidor próprio, multiunidades.

## Licença

[MIT](LICENSE) — use, estude e adapte livremente.
