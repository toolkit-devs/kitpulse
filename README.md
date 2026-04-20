# Kit-Pulse

Plataforma de pesquisa qualitativa com IA — conduz entrevistas em vídeo moderadas por inteligência artificial e sintetiza insights automaticamente.

## Stack

- **Frontend**: Next.js 15 + React 19 + Tailwind + shadcn/ui
- **Backend**: Node.js + Express + Socket.io
- **Banco**: PostgreSQL + Prisma
- **Vídeo**: LiveKit (entrevistas em tempo real)
- **IA**: OpenAI (GPT-4o, Whisper, TTS) + Anthropic + Google AI (Imagen 4, Veo 3) + Tavus (avatares)
- **Monorepo**: pnpm + Turborepo

## Estrutura

```
kit-pulse/
├── apps/
│   ├── web/          # Frontend Next.js
│   └── server/       # Backend Express
├── packages/
│   ├── database/     # Prisma schema + client
│   ├── ai-core/      # Abstração de IA
│   └── shared/       # Types/constants compartilhados
└── docker-compose.yml
```

## Requisitos

- Node.js 20+
- pnpm 9.15+
- PostgreSQL 16 (via Docker ou local)

## Desenvolvimento local

### 1. Instalar dependências

```bash
pnpm install
```

### 2. Configurar variáveis de ambiente

Copie os exemplos e preencha com suas chaves:

```bash
cp .env.example apps/server/.env
cp apps/web/.env.local.example apps/web/.env.local  # se existir
```

Mínimo necessário:
- `DATABASE_URL` — conexão Postgres
- `JWT_SECRET` — string aleatória longa
- `OPENAI_API_KEY` — chave OpenAI

### 3. Subir o banco

```bash
docker compose up -d postgres
```

### 4. Aplicar schema + gerar client

```bash
pnpm db:push
pnpm db:generate
```

### 5. Rodar

```bash
pnpm dev
```

Acesse `http://localhost:3000`.

## Deploy em produção

O projeto inclui `Dockerfile`, `docker-compose.production.yml` e `nginx.conf` prontos para deploy em VPS.

Veja o `.env.production.example` para as variáveis necessárias.

## Scripts úteis

| Comando | Descrição |
|---------|-----------|
| `pnpm dev` | Dev server (web + server) |
| `pnpm build` | Build de produção |
| `pnpm db:push` | Sincroniza schema com o banco |
| `pnpm db:generate` | Regenera Prisma client |
| `pnpm db:studio` | Abre Prisma Studio |

## Funcionalidades

- Criação de pesquisas com wizard + AI Copilot
- Guia de discussão gerado por IA
- Entrevistas em vídeo moderadas por IA (LiveKit + Tavus)
- Transcrição em tempo real
- Extração automática de insights e temas
- Síntese cruzada de múltiplas entrevistas
- Formulários customizáveis com perguntas geradas por IA
- Documentos (upload + análise automática de PDF/DOCX)
- Stories: narrativas visuais com imagens (Imagen) e vídeos (Veo 3)
- Exportação para PDF e PPTX
- Compartilhamento de pesquisas entre usuários
- Link de observação invisível para administradores
- Recrutamento de participantes com IA (Tavily)
