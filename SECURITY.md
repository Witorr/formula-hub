# Segurança do FormulaHub

## Avaliação local de 18/12/2026

O trabalho cobre revisão das rotas, validação, uso do banco, dependências e
testes isolados de abuso. Banco, Redis e Gemini foram simulados nos testes.
Não houve extração de dados reais nem comprovação de comprometimento remoto.
O resultado não substitui um pentest HTTP em homologação nem valida as regras
de rede, TLS, privilégios/RLS do banco ou configuração da hospedagem.

O Daybreak retornou acesso negado/workspace não elegível. Nenhuma varredura
em nuvem ou configuração de monitoramento do Daybreak foi realizada.

## Controles implementados

- O acesso à geração continua público. Origin é defesa para navegadores,
  não autenticação: clientes HTTP podem informar esse cabeçalho.
- Token bucket: capacidade inicial de 8, reposição contínua de 4 por minuto.
  O limite identifica IPs, não pessoas. Pessoas na mesma rede podem compartilhar
  a cota; IPs diferentes têm cotas diferentes.
- Redis REST executa os limites, reserva de chamadas e locks atomicamente.
  Todas as instâncias de produção devem compartilhar Redis e prefixo.
  Sem Redis ou em falha, produção responde 503 antes de chamar a IA.
  Desenvolvimento sem Redis usa memória e não oferece coordenação distribuída.
  A integração Upstash pelo Marketplace da Vercel fornece `KV_REST_API_URL` e
  `KV_REST_API_TOKEN`, aceitos como alternativa ao par `UPSTASH_REDIS_REST_*`.
  A conexão com nome `FORMULA_HUB` também é aceita, através do par
  `FORMULA_HUB_KV_REST_API_URL` e `FORMULA_HUB_KV_REST_API_TOKEN`.
  Não preencher um par parcialmente: as credenciais de duas bases não se misturam.
  Sem prefixo explícito, `VERCEL_ENV` separa produção, preview e desenvolvimento.
- Só são aceitos IPs de um cabeçalho explicitamente confiável. Vercel usa
  `x-vercel-forwarded-for` quando `VERCEL=1`. Em infraestrutura própria, configurar
  `TRUSTED_CLIENT_IP_HEADER` somente se o proxy sobrescrever o cabeçalho e impedir
  acesso direto ao servidor. Sem IP confiável, há uma cota compartilhada `unknown`.
- `AI_DAILY_CALL_LIMIT=500`: teto de reservas por dia UTC, para toda a aplicação.
  Uma fórmula nova reserva 2 chamadas (geração e tradução); completar traduções
  de um registro existente reserva 1. Reserva não é reembolsada após erro/timeout.
  Consulta de resultado salvo sem traduções pendentes não consome esse teto.
  É um limite de chamadas, não de reais ou tokens; configurar limites de cobrança
  também no provedor. Scripts administrativos são executados pelo operador e
  não passam pelo orçamento da rota pública.
- Lock por consulta exata, com expiração de 150 segundos. Pedidos simultâneos
  idênticos recebem 429/Retry-After; consultas diferentes continuam possíveis.
  A hospedagem deve respeitar o prazo máximo de 120 segundos da rota.
- JSON limitado a 4 KiB durante a leitura, com tipos de conteúdo e campos
  permitidos. Respostas da IA têm dimensões e coordenadas verificadas.
- Catálogo com páginas de até 100 registros e cursor. A home começa com até
  100 registros dinâmicos e oferece carregar mais. Busca e indicadores refletem
  os registros carregados, conforme o aviso da interface.
- Cabeçalhos contra enquadramento, MIME sniffing e recursos desnecessários.
  A CSP limita enquadramento/objetos/base; não é uma política completa de scripts.

## Ativação e monitoramento

1. Configurar em homologação as variáveis documentadas em
   `formulahub/.env.example`. Usar banco/Redis/chave Gemini de teste e prefixo
   exclusivo. Nenhum serviço ou assinatura foi criado automaticamente.
2. Validar a confiança do proxy, o 429 e Retry-After, a indisponibilidade de Redis,
   o compartilhamento entre instâncias e o orçamento com valores pequenos.
3. Publicar `.github/workflows/security.yml` e `.github/dependabot.yml` no GitHub.
   O workflow executa testes, auditoria de produção (falha com alerta alto/crítico),
   relatório completo incluindo ferramentas de desenvolvimento, Gitleaks no
   histórico e CodeQL em push/PR da main e semanalmente. Dependabot verifica
   npm e GitHub Actions semanalmente.
4. Conferir a primeira execução em Actions e os resultados em Security. CodeQL
   em repositório privado depende da habilitação/licença do GitHub Code Security.
   O Gitleaks Action pode exigir licença em organizações. Falhas de acesso/licença
   devem ser resolvidas antes de considerar o monitoramento ativo.
5. Configurar proteção da branch para exigir os checks aprovados. Criar o arquivo
   de workflow não ativa proteção de branch ou notificações por conta própria.

As credenciais `.env` locais foram preservadas. Não publicar segredos em commits,
artefatos ou relatórios. Usar dados fictícios: o catálogo gerado é público e não
é um local para armazenar informações confidenciais inseridas em buscas.

Foram atualizados Next.js, o SDK Gemini e dependências compatíveis. O PostCSS
interno do Next usa override dentro da versão principal 8 para receber as
correções atuais. As dependências `package.json` e `firebase-tools` foram removidas:
não há imports, comandos de deploy ou configuração Firebase no repositório.
O build não depende delas. Uma futura implantação Firebase deve configurar sua
CLI atual no fluxo de deploy apropriado.
O plugin Typography, sem uso em CSS/configuração, também foi removido para
eliminar seu parser vulnerável. `parse5`, usado nos testes, passou a ser uma
dependência de desenvolvimento explícita.

## Verificação após as correções

- 44 testes automatizados, incluindo bloqueio antes de chamadas/escritas,
  retorno de cotas, orçamento, locks, esquema e paginação.
- TypeScript sem erros e build de produção aprovado em cópia temporária.
- Testes HTTP contra esse build: origem externa 403, Redis não configurado
  503 com Retry-After, página inválida 400 e cabeçalhos de segurança presentes.
  O servidor temporário foi encerrado; não usou banco/provedor reais.
- Última auditoria npm após a limpeza: zero alertas, incluindo desenvolvimento.
  É um retrato do banco de avisos naquele momento, não garantia de ausência
  de vulnerabilidades ou de segurança da implantação.
- Redis real, Gemini real, banco de homologação e execuções do GitHub Actions
  ainda precisam de validação no ambiente configurado.

Falhas inesperadas da geração registram `generation_failure` com referência da
requisição, etapa, identificador do erro, código interno e status do provedor.
Não são registrados prompts, mensagens brutas do provedor ou credenciais. As
respostas 500/503 incluem a referência para correlação, mantendo a mensagem
amigável na interface.
