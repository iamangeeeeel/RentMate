FROM node:22-alpine

ENV NODE_ENV=production
ENV PORT=5173

WORKDIR /app

COPY package.json ./
COPY server.js ./
COPY RentMate/ ./RentMate/

USER node

EXPOSE 5173

CMD ["node", "server.js"]
