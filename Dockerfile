FROM node:22-alpine AS builder

WORKDIR /app

COPY package.json ./
RUN npm install --no-package-lock

COPY . .
RUN npm run build

FROM node:22-alpine AS production

WORKDIR /app

RUN apk add --no-cache curl tzdata
ENV TZ=America/Bogota

COPY --from=builder /app/package.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/data ./data
COPY --from=builder /app/sql ./sql
RUN chown -R 1000:1000 /app/data

EXPOSE 3000

CMD ["node", "dist/main"]
