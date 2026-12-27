FROM node:24-alpine
WORKDIR /jeu
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY serveur.js partie.js ./
COPY public ./public
USER node
ENV NODE_ENV=production PORT=8080
CMD ["node", "serveur.js"]
