FROM node:22-alpine

ENV NODE_ENV=production
ENV PORT=5181

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY src/ ./src/
COPY database/ ./database/
COPY public/ ./public/

USER node

EXPOSE 5181

CMD ["node", "src/server.js"]
