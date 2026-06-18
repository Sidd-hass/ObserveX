# Stage 1: Build React static assets
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci --no-audit
COPY . .
RUN npm run build

# Stage 2: Serve using Node.js express
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production --no-audit
COPY --from=builder /app/dist ./dist
COPY server.js ./
EXPOSE 3000
ENV PORT=3000
CMD ["node", "server.js"]
