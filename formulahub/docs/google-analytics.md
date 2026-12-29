# Google Analytics 4 no FormulaHub

## Estado da entrega

Integração implementada no código para o fluxo `G-PY2SP4TM49`, informado pelo
responsável pelo projeto e configurado no `.env` local. Ativação depende da
configuração do fluxo e de uma publicação na Vercel. As variáveis Production
foram cadastradas pelo responsável pelo projeto.
Não há envio ao Google sem aceite do visitante. Não há coleta em `next dev`
nem em deploys Preview da Vercel.

Validação local em 22/12/2026: 51 testes passaram, TypeScript sem erros,
build de produção concluído e ESLint dos arquivos TypeScript alterados sem
erros (um aviso preexistente sobre fontes no layout). Publicação e recebimento
no GA4 ainda estão pendentes. A publicação do código será feita pelo GitHub;
a confirmação de recebimento deve ser feita no Tempo real do Google Analytics.

## 1. Criar conta, propriedade e fluxo

Não é necessário comprar um domínio. Use o endereço HTTPS estável de produção
fornecido pela Vercel (`https://formula-hub-coral.vercel.app`), não a URL de um deploy
temporário. O site precisa estar acessível aos visitantes; confira o Deployment
Protection da produção.

1. Entre em https://analytics.google.com/ com a conta que administrará o projeto.
2. Em Administrador, crie uma conta (se necessário) e uma propriedade chamada
   FormulaHub. Escolha Brasil e o fuso de Fortaleza, e configure os dados do negócio.
3. Crie um fluxo de dados **Web**, com a URL de produção e nome FormulaHub Web.
4. Copie o **ID de medição**, no formato `G-XXXXXXXXXX`. Não use o ID numérico da
   propriedade nem uma chave de API. Não é necessário criar conta de serviço.
5. Em **Medição otimizada**, desative a coleta automática de visualizações de
   página, incluindo alterações baseadas no histórico do navegador. O código
   envia `page_view` manualmente; combinar ambos duplica as visitas.
6. Desative também pesquisa no site, interações com formulários e outras medições
   automáticas nesta primeira etapa. Assim, termos de pesquisa, exemplos e textos
   digitados não entram na coleta automática. A implementação mede páginas.
7. Mantenha Google Signals e personalização publicitária desabilitados. Não adicione
   outra tag GA4 pelo painel, por GTM ou por um snippet copiado: já existe uma tag no código.

O Google recomenda Tag Manager para gerenciar tags pela interface. Esta integração
usa a alternativa oficial `gtag.js` diretamente, sem dependência adicional. Se migrar
para GTM, substitua esta integração para evitar duplicação e preserve o consentimento.

## 2. Ambiente

Na `.env` local, adicione (o ID é público; não é uma credencial):

```dotenv
NEXT_PUBLIC_GA_MEASUREMENT_ID=G-PY2SP4TM49
GOOGLE_ANALYTICS_ENABLED=false
```

Na Vercel: projeto FormulaHub → Settings → Environment Variables → **Production**:

```dotenv
NEXT_PUBLIC_GA_MEASUREMENT_ID=G-PY2SP4TM49
GOOGLE_ANALYTICS_ENABLED=true
```

Não habilite em Preview/Development. As variáveis são lidas na integração do layout;
variáveis `NEXT_PUBLIC_*` também podem ser incorporadas ao build pelo Next.js.
Após mudar valores, faça um novo deploy. Não versione `.env`.

## 3. Consentimento e dados medidos

- A preferência fica no cookie `fhAnalyticsConsent` por 180 dias, sem identificador.
- Somente o popup é exibido quando não existe uma preferência válida; não há faixa
  ou botão permanente após o rodapé. Aceitar ou recusar fecha o popup.
- Ao apagar o cookie de preferência ou após sua expiração, o popup volta a aparecer
  no próximo acesso. Limpar apenas o cache não necessariamente apaga cookies.
- Aceitar carrega a tag assíncrona e habilita apenas `analytics_storage`.
  Armazenamento e personalização de anúncios permanecem negados.
- Recusar antes do aceite não carrega a tag e não envia pings ao Google
  (Consent Mode básico).
- `page_view` mede a página inicial e mudanças de pathname no App Router.
  Uma mudança apenas no filtro/query string não é outra visualização.
- URLs enviadas pelo código não contêm query string ou fragmento. A referência
  externa mantém apenas a origem, reduzindo o detalhamento da aquisição.
- Não são enviados prompts, fórmulas, exemplos, e-mails ou identificadores de usuário
  pelo código desta integração. Não coloque dados pessoais em caminhos de páginas.
- O Google processa dados técnicos de acesso, como dispositivo, sessão e origem.
  A medição depende do aceite, da rede e de bloqueadores; não é um contador completo
  de todas as requisições nem uma ferramenta de autorização de acesso.

## 4. Publicação

1. Execute `npm.cmd test`, `npx.cmd tsc --noEmit` e `npm.cmd run build` em `formulahub`.
2. Revise e publique somente os arquivos da integração. Preserve alterações locais
   de outras tarefas; confira também os commits que irão para produção.
3. Confira na Vercel a branch de produção e o Root Directory `formulahub`.
   Faça deploy da revisão pretendida com as variáveis Production configuradas.
4. Aguarde o status Ready e abra o domínio estável de produção.

## 5. Validar na produção

1. Abra uma janela privada, sem bloqueadores, e DevTools → Network.
2. Antes de escolher e depois de recusar: não deve haver `gtag/js` nem requisições
   `g/collect` desta integração; nenhum cookie `_ga*` deve ser criado.
3. Limpe os cookies/dados do site e recarregue para exibir o popup novamente.
   Aceite a medição. Verifique um carregamento de
   `googletagmanager.com/gtag/js?id=G-...` e o envio `g/collect` para o ID correto,
   com `en=page_view`. Confira que URLs do payload não carregam query/fragmento.
4. No Analytics, abra Relatórios → Tempo real e confirme a visita na propriedade
   correta. Use https://tagassistant.google.com/ para inspecionar a tag e o
   consentimento. Para DebugView, habilite o modo de depuração pelo Tag Assistant;
   não mantenha `debug_mode` ligado para todos os visitantes.
5. Recarregar deve registrar uma visita de página; se houver links entre rotas,
   navegar e voltar deve registrar uma por transição, sem duplicatas. Filtrar
   fórmulas na mesma página não conta outra visita.
6. Após aceitar ou recusar, recarregue e navegue: o popup deve permanecer fechado
   e não deve haver faixa após o rodapé. Apague os cookies/dados do site e
   recarregue: o popup deve voltar. Ao recusar nesse novo acesso, nenhuma tag
   ou requisição de medição deve ser enviada.
7. Confira o consentimento e o layout em PT/EN/FR/ES e em tela móvel.

Os testes automatizados usam navegador simulado e não comprovam recebimento pelo
Google. Só marque a ativação como concluída após observar um evento real no GA4.

## 6. Desativar ou trocar de domínio

Para interromper a integração, configure `GOOGLE_ANALYTICS_ENABLED=false` na Vercel
e publique novamente. Para migrar o domínio, atualize a URL do fluxo e confira as
configurações da tag. Preferências e cookies do host antigo não migram automaticamente.

## Referências

- [Google Analytics para sites](https://developers.google.com/analytics/devguides/collection/ga4/web?hl=pt-br)
- [Configuração da tag](https://developers.google.com/tag-platform/gtagjs/configure)
- [Visualizações e prevenção de duplicatas](https://developers.google.com/analytics/devguides/collection/ga4/views)
- [Consent Mode](https://developers.google.com/tag-platform/security/guides/consent)
- [Aplicações com navegação dinâmica](https://developers.google.com/analytics/devguides/collection/ga4/single-page-applications)
