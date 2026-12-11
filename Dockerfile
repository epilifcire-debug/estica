FROM node:22-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY . .
ENV PORT=80
EXPOSE 80
CMD ["node", "server.mjs"]
