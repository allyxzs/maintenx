# SECURITY — MaintenX v0.2.0

## Postura

O MaintenX é uma aplicação local, monousuária, sem backend. Não há autenticação, contas, tokens, chaves de API ou telemetria. Nenhum dado sai do navegador: nenhuma requisição de rede é feita pelas funcionalidades do produto (as fontes do Google são opcionais e apenas estéticas; sem internet, o sistema funciona igual).

## Medidas implementadas

- **XSS**: todo conteúdo dinâmico entra por `textContent`/`createTextNode`/`createElement`; não há `innerHTML` com dados do usuário; atributos definidos via API do DOM; o único `esc()` de HTML existe para contextos de atributo.
- **CSV**: células que começam com `= + - @` tab ou CR recebem apóstrofo prefixo (neutralização de injeção de fórmulas em Excel/LibreOffice); campos com separador/aspas/quebra são citados com escape `""`.
- **Importação de backup**: validação estrutural (app, kind, schema, listas, limites de tamanho ≤ 5.000 registros/coleção, settings/meta presentes) antes de substituir dados; substituição só após confirmação explícita; leitura local via `FileReader` com limite de 5 MB.
- **Entradas**: todas validadas (`validation.js`) — obrigatoriedade, tipos, faixas, datas ISO, enums fechados, sanitização de caracteres de controle e limites de tamanho.
- **Sem execução dinâmica**: `eval`, `new Function` e `setTimeout(string)` não são usados.
- **Erros**: falhas de storage e operações causam rollback transacional e mensagem honesta; nunca sucesso falso.

## Limitações assumidas (não são promessas)

- **Sem criptografia**: os dados em `localStorage` estão em texto claro no perfil do navegador. Qualquer pessoa com acesso ao computador/perfil lê os dados. Não implementamos criptografia fictícia — o mitigador correto é backup + controles do sistema operacional.
- **Sem multiusuário/autenticação**: técnicos são perfis de gestão de tarefas, não contas.
- **Integridade por aplicação**: as regras de integridade referencial valem dentro do app; um usuário com acesso ao devtools pode editar o localStorage diretamente.
- **Backup não confidencial**: o JSON exportado contém todos os dados em aberto — trate como documento sensível.

## Denúncias

Projeto educacional/MVP sem canal formal. Abra uma issue no repositório descrevendo o problema, com passos de reprodução.
