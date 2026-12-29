<div align="center">

# FormulaHub

Integração GA4, consentimento e publicação na Vercel: [guia de configuração](docs/google-analytics.md).

Controles de acesso público à IA, configuração de homologação e monitoramento
estão documentados em [SECURITY.md](../SECURITY.md). Em produção, a geração
requer Redis REST compartilhado (`UPSTASH_REDIS_REST_URL` e
`UPSTASH_REDIS_REST_TOKEN`); preencher as variáveis da `.env.example` na
hospedagem. Sem essa configuração, a geração responde temporariamente 503.
A integração Upstash no Marketplace da Vercel injeta `KV_REST_API_URL` e
`KV_REST_API_TOKEN`, também aceitos automaticamente pelo servidor.

## Hub comparativo de fórmulas entre Excel, DAX, Power Fx, SQL e Python

Encontre a equivalência de qualquer fórmula entre as principais linguagens de análise de dados — com exemplos práticos e visualização animada de cada operação.

![Next.js](https://img.shields.io/badge/Next.js-15-black?style=flat-square&logo=next.js)
![TypeScript](https://img.shields.io/badge/TypeScript-5-blue?style=flat-square&logo=typescript)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-4-38bdf8?style=flat-square&logo=tailwindcss)

</div>

---

## O que é

O FormulaHub é uma referência e uma documentação interativa para analistas e desenvolvedores que transitam entre diferentes plataformas de dados. Em vez de decorar sintaxes diferentes, você pode busca a operação (ex: "uma busca vertical") e vê como ela é escrita em cada linguagem, lado a lado.

**Linguagens cobertas:** Excel · DAX (Power BI) · Power Fx (Power Apps) · SQL · Python (Pandas)

**Categorias de fórmulas:** Busca e Referência · Lógica · Matemática e Estatística · Texto · Data e Hora

---

## Funcionalidades

- **Busca** por nome, sintaxe ou exemplo em todas as linguagens simultaneamente
- **Filtro por categoria** para navegar por tipo de operação
- **Visualizador animado** — clique em "Ver em ação" para ver uma simulação passo a passo de como a fórmula processa os dados, com contexto visual específico por linguagem (planilha, dashboard, query, etc.)
- **Modo comparativo** — exibe todas as linguagens empilhadas no mesmo card para comparação direta
- **Copiar exemplo** com um clique

---

## Rodando localmente

**Pré-requisito:** Node.js compatível com Prisma 6 (por exemplo, 22.11+ na linha 22).

```bash
# Instalar dependências
npm install

# Iniciar servidor de desenvolvimento
npm run dev
```

Acesse [http://localhost:3000](http://localhost:3000).

### Prisma e PostgreSQL

`prisma` e `@prisma/client` estão fixados em **6.19.3**. Mantenha os dois
pacotes alinhados ao atualizar. O projeto preserva o gerador `prisma-client-js`
e o motor atual; a arquitetura sem Rust não foi habilitada.

Os overrides de `@prisma/config@6.19.3` fixam `deepmerge-ts` em 8.0.2 e
`effect` em 3.22.1 para corrigir GHSA-ggr8-5vv4-36mx e GHSA-7589-6fvf-x4pw.
Ao atualizar o Prisma, reavalie esses overrides e execute
`npm audit --omit=dev --audit-level=high`, além dos testes e do build.

Configure `DATABASE_URL` no ambiente ou no `.env`. O `prisma.config.ts` carrega
o `.env` explicitamente e participa da checagem de TypeScript.
`npm install` e `npm run build` geram o cliente, sem aplicar migrações no banco.

Na atualização 5.22 → 6.19.3, o schema foi preservado. A validação incluiu
schema, TypeScript, testes, ESLint da configuração e build, além de leitura,
paginação do catálogo, escrita com relações/JSON, traduções e rollback em um
PostgreSQL temporário isolado. O banco de produção não foi migrado.

---

## Estrutura do projeto

```text
formulahub/
├── app/                  # Páginas e layout (Next.js App Router)
├── components/
│   ├── FormulaCard.tsx   # Card com tabs por linguagem
│   └── FormulaVisualizer.tsx  # Modal de visualização animada
└── data/
    ├── formulas.ts       # Fórmulas e equivalências por linguagem
    └── visualizations.ts # Dados de animação por operação
```

---

## Adicionando fórmulas

Edite [data/formulas.ts](data/formulas.ts) para adicionar novas operações — cada entrada precisa de sintaxe, descrição e exemplo para as 5 linguagens.

Para adicionar visualização animada à nova fórmula, edite [data/visualizations.ts](data/visualizations.ts) com os dados da tabela e os passos da animação.

## Internacionalização

O seletor PT/EN/FR/ES atualiza interface, catálogo, comparação, exemplos e visualização. O idioma fica no cookie `fhLocale` por um ano e também é aplicado no HTML e nos metadados da próxima visita. Categorias e identificadores continuam estáveis no banco, com rótulos traduzidos na interface.

As sete operações locais usam `data/translations.json`. As operações do PostgreSQL preservam o original em português e armazenam os dicionários EN/FR/ES em `OperationTranslation`, vinculados por operação e idioma. Trocar de idioma não faz chamadas de IA. Novas gerações tentam salvar os três idiomas; se a tradução estiver indisponível, o original é salvo e pode ser traduzido depois.

Execute dentro de `formulahub`, com `DATABASE_URL` e `GEMINI_API_KEY` configuradas no `.env`:

```bash
# Somente diagnóstico: nenhuma escrita e nenhuma chamada de IA
npm run i18n:catalog

# Instala apenas a tabela complementar, preservando as tabelas existentes
npm run i18n:catalog -- --init-schema

# Traduz registros pendentes, sem sobrescrever os originais
npm run i18n:catalog -- --apply
```

O preenchimento grava uma operação por transação e pode ser retomado após falhas. Dicionários com campos ausentes ou textos de origem alterados são considerados pendentes. Não é necessário executar `prisma db push` ou recriar o banco. O comando usa TypeScript das dependências de desenvolvimento; execute no ambiente de desenvolvimento/manutenção.

**Texto e código têm regras diferentes:** Excel usa nomes de funções e separadores locais (por exemplo, PROCV/VLOOKUP/RECHERCHEV/BUSCARV). DAX, SQL, Python e Power Fx preservam palavras-chave e APIs; os identificadores dos exemplos precisam continuar coerentes com os dados demonstrados. A tradução atual usa a integração Gemini existente com saída estruturada e validação de formato e conteúdo. Essa validação não executa o código nem comprova sua equivalência semântica; novas fórmulas geradas precisam de revisão técnica.

Para uma integração futura de tradução de prosa, [DeepL API Free](https://support.deepl.com/hc/en-us/articles/360020685720-Usage-count-and-billing-in-DeepL-API) oferece até 500.000 caracteres por mês; [LibreTranslate](https://docs.libretranslate.com/) pode ser executado gratuitamente em servidor próprio (a instância hospedada oficial exige chave paga). Essas APIs de texto não substituem a localização técnica das fórmulas. A gratuidade e os limites do Gemini dependem do projeto e do plano configurados; nenhuma nova assinatura foi adicionada.
