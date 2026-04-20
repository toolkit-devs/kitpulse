#!/bin/bash
set -e

echo "=== Kit-Pulse Deploy ==="

# 1. Verificar .env.production
if [ ! -f .env.production ]; then
  echo "ERRO: Crie o arquivo .env.production antes de fazer deploy!"
  echo "  cp .env.production.example .env.production"
  echo "  nano .env.production  # preencha as variáveis"
  exit 1
fi

# 2. Carregar variáveis
export $(grep -v '^#' .env.production | xargs)

# 3. Build e start
echo ">> Construindo imagens Docker..."
docker compose -f docker-compose.production.yml --env-file .env.production build

echo ">> Iniciando serviços..."
docker compose -f docker-compose.production.yml --env-file .env.production up -d

# 4. Aguardar postgres
echo ">> Aguardando banco de dados..."
sleep 5

# 5. Rodar migrations
echo ">> Aplicando migrations no banco..."
docker compose -f docker-compose.production.yml exec server \
  npx prisma db push --schema=./packages/database/prisma/schema.prisma --accept-data-loss

echo ""
echo "=== Deploy concluído! ==="
echo "Acesse: http://$(curl -s ifconfig.me)"
echo ""
echo "Para SSL, rode:"
echo "  docker compose -f docker-compose.production.yml run --rm certbot certonly --webroot -w /var/www/certbot -d seudominio.com"
echo "  Depois edite nginx.conf e descomente as linhas de SSL"
