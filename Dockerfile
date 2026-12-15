FROM node:24-alpine

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY server.js ./
COPY db ./db
COPY services ./services
COPY css ./css
COPY js ./js
COPY index.html evento.html admin.html checador.html mapas.html ./
COPY assets/logo-vp.png assets/icon.svg assets/og-logo.jpg assets/favicon-vp.png ./assets/
COPY assets/posters ./assets/posters

RUN mkdir -p /app/data /app/data/wa-auth /app/assets/uploads

ENV PORT=3000
EXPOSE 3000

CMD ["node", "server.js"]
