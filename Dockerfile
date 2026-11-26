# Robo Coders simulator backend (NestJS + Prisma). On start: apply simulator-DB migrations, then serve /api on PORT.
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json prisma.config.ts ./
COPY prisma ./prisma
# devDependencies too: the prisma CLI runs the migrations at start
RUN npm ci --include=dev
COPY . .
RUN npm run build
EXPOSE 3100
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/main"]
