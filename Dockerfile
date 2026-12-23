FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund
COPY *.mjs *.sql ./
COPY domain ./domain
COPY repositories ./repositories
COPY migrations ./migrations
COPY public ./public
COPY test ./test
USER node
CMD ["node", "server.mjs"]
