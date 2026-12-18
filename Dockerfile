# GRA-Präsentation – Laufzeit ohne Abhängigkeiten
FROM node:22-alpine AS build
WORKDIR /src
COPY package*.json ./
RUN npm ci --ignore-scripts
COPY . .
# Der Gruppenentwurf liegt außerhalb dieses Ordners: requirements.json wird vorab erzeugt und mitkopiert.
RUN node tools/copy-vendor.mjs

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=8080 DATA_DIR=/app/data
COPY --from=build /src/server.js ./
COPY --from=build /src/package.json ./
COPY --from=build /src/public ./public
RUN mkdir -p /app/data && chown -R node:node /app/data
USER node
EXPOSE 8080
VOLUME ["/app/data"]
CMD ["node", "server.js"]
