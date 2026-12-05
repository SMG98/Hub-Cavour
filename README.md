# Cavour Hub

Aplicação web privada para a operação da **Cavour** (sapatos, cintos, carteiras, mochilas e malas de terno).
Traz a casca compartilhada do hub, o módulo **Financeiro** (com **Fornecedores** e **Contas a pagar**) o módulo **Clientes** e o módulo **Produtos**.

| Área | O que faz |
| --- | --- |
| Visão geral | Atalhos para os módulos e resumo das parcelas vencidas e a vencer |
| Financeiro | Resumo do período, fluxo de caixa, pró-labore, contas a pagar e categorias |
| Fornecedores | Cadastro com busca, pedidos, pagamentos, saldo em aberto, vencido e próximo vencimento |
| Clientes | Cadastro (nascimento, endereço, empresa, contato), pedidos com vários produtos, situação (comprado, em andamento, desejado), contagem por tipo de produto, lista de desejos e aniversariantes do mês |
| Produtos | Catálogo da marca com fotos, categoria, código (SKU) automático, cores e numeração (variações), custo, preço, margem e markup, estoque por variação com entradas, saídas, contagem e histórico, aviso de estoque baixo. Pedidos de clientes podem escolher o produto do catálogo: compras dão baixa no estoque e desejos mostram quem está esperando. Fotos ficam em `data/fotos-produtos/` |

## Tecnologia

- Next.js 16 (App Router, Server Actions) + React 19 + TypeScript + Tailwind CSS 4
- SQLite (better-sqlite3) com migrações do Drizzle em `drizzle/`
- Sessão cifrada em cookie (iron-session) e senha com bcrypt
- Testes: Vitest (regras de saldo e pagamentos) e Playwright (fluxos pela interface)

Requer **Node.js 20.9 ou mais novo**.

## Como rodar localmente

```bash
# 1. Instalar dependências
npm install

# 2. Criar o banco, aplicar migrações e semear as categorias (idempotente)
npm run db:migrate

# 3. Configurar o proprietário (pede nome, e-mail e senha; nenhuma senha vem pronta)
#    Também gera SESSION_SECRET em .env.local se ainda não existir.
npm run owner:setup

# 4a. Desenvolvimento
npm run dev

# 4b. Ou produção local
npm run build && npm start
```

Abra http://localhost:3000 e entre com o e-mail e a senha definidos no passo 3.

- Trocar a senha: `npm run owner:setup -- --reset`
- Sem terminal interativo: `OWNER_NAME=... OWNER_EMAIL=... OWNER_PASSWORD=... npm run owner:setup`
- O banco fica em `./data/cavour.db` (mude com `DATABASE_PATH`). Faça cópia de segurança dessa pasta.
- O app também aplica migrações e categorias ao iniciar, então o passo 2 é opcional.
- Em produção atrás de HTTPS o cookie é `Secure`. Para testar `npm start` por IP da rede local sem HTTPS, use `INSECURE_COOKIES=1`.

## Verificações

```bash
npm run typecheck   # TypeScript
npm run lint        # ESLint
npm test            # Vitest: saldos, categorias, contas a pagar e pagamentos
npm run build
npm run test:e2e    # Playwright: fluxos 1 a 6 da especificação (precisa do build)
```

Para o Playwright, instale o navegador uma vez com `npx playwright install chromium`
(ou aponte `PW_CHROMIUM_PATH` para um Chrome/Chromium existente).
Os testes de ponta a ponta usam um banco separado em `data/e2e/`.

## Regras principais

- **Dinheiro** em centavos inteiros. Total de cada item = quantidade × preço, arredondado meio para cima no centavo.
- **Datas** no fuso `America/Sao_Paulo` (hoje, meses e vencimentos); exibidas como DD/MM/AAAA.
- **Livro-caixa único** (`cash_movements`): fonte da lista de lançamentos e de todos os totais.
- **Saldos**: sem saldo inicial, o caixa parte de zero. Com saldo inicial (valor + data), a abertura soma as
  movimentações da data-base até a véspera do período e o fechamento até o último dia. Se o período começa antes da
  data-base, a abertura fica indisponível e o fechamento é marcado “calculado a partir de”; se termina antes, não há saldo.
- **Pagamento a fornecedor** grava o pagamento e a despesa vinculada na mesma transação (vínculo único). O saldo da
  parcela é conferido com trava de escrita, então envios simultâneos não pagam a mais, e o reenvio do mesmo formulário
  (mesma chave) não duplica. Correções e estornos atualizam pagamento, caixa e saldo juntos e ficam no histórico.
- **Status** (A pagar, Parcialmente pago, Pago) vem do histórico de pagamentos; **Vencido** = vencimento antes de hoje com saldo.
- **Pedidos de clientes**: um pedido reúne vários produtos (sapato, cinto, carteira, mochila, mala de terno) do mesmo dia.
  Situação: *Comprado* (entregue), *Em andamento* ou *Desejado* (sem estoque). Preço é obrigatório em compras e opcional
  em desejos. Total gasto = compras + em andamento. Os pedidos de clientes ainda **não** lançam entradas no Financeiro.
- **Arquivar** categoria, fornecedor ou cliente tira das opções novas, mas mantém os registros antigos legíveis.

## Estrutura

```
src/
  app/(hub)/          casca e rotas protegidas (visão geral, financeiro, fornecedores)
  app/login/          entrada do proprietário
  actions/            server actions (sempre chamam requireOwner)
  modules/financeiro/ categorias, livro-caixa, resumo e saldos
  modules/fornecedores/
  modules/contas-a-pagar/ pedidos, parcelas, pagamentos
  modules/clientes/   cadastro de clientes e pedidos
  db/                 schema, cliente e seed
  lib/                dinheiro, datas, autenticação
drizzle/              migrações SQL
tests/                testes de regras (Vitest)
e2e/                  fluxos pela interface (Playwright)
```

Para adicionar uma área nova: crie `src/modules/<area>/` para as regras, as rotas em `src/app/(hub)/<area>/`
e um item em `AREAS` no `src/app/(hub)/layout.tsx`.
