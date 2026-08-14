FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/config/package.json packages/config/package.json
COPY packages/types/package.json packages/types/package.json
COPY packages/ui/package.json packages/ui/package.json
COPY packages/validation/package.json packages/validation/package.json
RUN npm ci

FROM deps AS build
WORKDIR /app
COPY . .
RUN DATABASE_URL="postgresql://edsis:edsis@localhost:5432/edsis?schema=public" npx prisma generate --schema apps/api/prisma/schema.prisma
RUN npm run build -w @edsis/api

FROM build AS prod-deps
RUN npm prune --omit=dev

FROM node:24-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/package.json /app/package-lock.json ./
COPY --from=build /app/apps/api/package.json apps/api/package.json
COPY --from=build /app/apps/api/dist apps/api/dist
COPY --from=build /app/apps/api/prisma apps/api/prisma
COPY --from=prod-deps /app/node_modules node_modules
EXPOSE 4000
CMD ["node", "apps/api/dist/src/main.js"]
