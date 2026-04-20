# Kit-Pulse — Plataforma de Pesquisa Qualitativa com IA

O Kit-Pulse é uma plataforma SaaS de **pesquisa qualitativa automatizada por inteligência artificial**, inspirada na [GetWhy](https://getwhy.io). Ele permite que pesquisadores conduzam estudos completos — desde o planejamento até a entrega de resultados — com entrevistas moderadas por IA, geração automática de insights e criação de conteúdo visual.

**URL de Produção:** https://kitpulse.io

---

## Fluxo Principal

```
Criar Estudo → Desenhar Pesquisa → Guia de Discussão → Entrevistas com IA → Insights → Síntese → Stories (vídeos)
```

---

## Funcionalidades

### 1. Estudos (Studies)
- O pesquisador cria um estudo com título, objetivo, briefing e público-alvo
- Cada estudo é individual por usuário (multi-tenancy)
- Fluxo em etapas (stepper) inspirado no GetWhy

### 2. Design de Pesquisa (Design)
- Copiloto IA ajuda a estruturar o estudo: hipóteses, incertezas, metodologia, público-alvo
- O pesquisador refina com a IA antes de prosseguir

### 3. Guia de Discussão (Guide)
- A IA gera automaticamente um roteiro de entrevista com seções e perguntas
- O pesquisador pode editar, reorganizar e personalizar
- Serve como base para a IA conduzir as entrevistas

### 4. Entrevistas Moderadas por IA (Interviews)
- A IA conduz entrevistas em tempo real via chat (Socket.IO)
- Adapta perguntas conforme as respostas do participante
- Detecta emoções e decide quando aprofundar ou avançar
- Finaliza automaticamente quando entende que a entrevista está completa
- Compartilhável via link — o participante acessa e conversa com a IA
- Extração automática de insights ao final

### 5. Insights
- Extraídos automaticamente de cada entrevista pela IA
- Organizados por temas com cores
- CRUD completo — criar, editar, deletar

### 6. Síntese (Synthesis)
- A IA analisa todos os insights e entrevistas do estudo
- Gera: sumário executivo, principais descobertas, recomendações e contradições
- Exportável em PDF e PowerPoint
- Audio Recap (narração em áudio)

### 7. Stories (Narrativas Visuais)
- A IA cria narrativas com múltiplas cenas baseadas nos dados do estudo
- Cada cena tem: título, texto, imagem (Imagen 4) e vídeo (Veo 3)
- Narração em áudio (TTS da OpenAI)
- Vídeo de Apresentação — vídeo longo com avatar IA narrando a pesquisa completa (configurável)

### 8. Compartilhamento (Share)
- Links compartilháveis para síntese, stories e insights
- Qualquer pessoa com o link pode visualizar (sem login)

---

## Stack Técnica

| Camada | Tecnologia |
|--------|-----------|
| Frontend | Next.js 15, React 19, Tailwind CSS, shadcn/ui |
| Backend | Node.js, Express, Socket.IO, TypeScript |
| Banco de Dados | PostgreSQL + Prisma ORM |
| IA Chat/Texto | OpenAI GPT-4o (moderação, síntese, insights) |
| IA Imagens | Google Imagen 4 |
| IA Vídeos | Google Veo 3 |
| IA Áudio | OpenAI TTS + Whisper |
| Monorepo | pnpm workspaces + Turborepo |
| Deploy | VPS Ubuntu (Hostinger), Nginx, PM2, Let's Encrypt SSL |

---

## Estrutura do Monorepo

```
kit-pulse/
├── apps/
│   ├── server/          # API Express + Socket.IO (porta 3001)
│   └── web/             # Frontend Next.js (porta 3000)
├── packages/
│   ├── ai-core/         # Serviço de IA (OpenAI, Anthropic)
│   ├── database/        # Prisma ORM + schema PostgreSQL
│   └── shared/          # Tipos e constantes compartilhados
├── ecosystem.config.js  # Configuração PM2 (produção)
├── turbo.json           # Configuração Turborepo
└── pnpm-workspace.yaml  # Workspaces pnpm
```

---

## Usuários

- **Pesquisadores** — criam estudos, configuram entrevistas, analisam resultados
- **Participantes** — acessam via link e respondem à entrevista com a IA
- Cada pesquisador vê apenas seus próprios dados (isolamento por usuário)

---

## Comandos Úteis

### Desenvolvimento local
```bash
pnpm dev              # Inicia frontend + backend em modo dev
pnpm build            # Build completo de todos os pacotes
pnpm db:generate      # Gera Prisma Client
pnpm db:push          # Sincroniza schema com o banco
pnpm db:studio        # Abre Prisma Studio (interface visual do banco)
```

### Produção (VPS)
```bash
pm2 status            # Ver status dos processos
pm2 logs              # Ver logs em tempo real
pm2 restart all       # Reiniciar todos os processos
pm2 logs kit-pulse-api   # Logs só da API
pm2 logs kit-pulse-web   # Logs só do frontend
```

### Atualizar em produção
```bash
# 1. Enviar arquivos atualizados via WinSCP
# 2. SSH na VPS e rodar:
cd /home/kitpulse
pnpm install
pnpm build
pm2 restart all
```

---

## Resumo

> Kit-Pulse é uma plataforma que automatiza pesquisa qualitativa de ponta a ponta: a IA planeja o estudo, conduz as entrevistas, extrai insights, gera sínteses e cria vídeos narrativos — tudo sem intervenção manual do pesquisador.
