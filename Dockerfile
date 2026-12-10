FROM node:22-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY src ./src
COPY public ./public
COPY fixtures ./fixtures
RUN mkdir -p data && chown -R node:node /app
ENV PORT=8080 NODE_ENV=production
USER node
EXPOSE 8080
CMD ["npx", "tsx", "src/server.ts"]
