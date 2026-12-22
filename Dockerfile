FROM node:24.15.0-bookworm-slim
# blender + webp: headless Blender hero renders (CPU Cycles), converted to WebP with cwebp.
RUN apt-get update && apt-get install -y --no-install-recommends chromium ca-certificates fonts-liberation dumb-init python3 git blender webp && rm -rf /var/lib/apt/lists/*
WORKDIR /app
# Railway CLI: creates the free Website-type service for each customer site (railway up --website).
RUN npm install -g @railway/cli@5.89.3
COPY package*.json ./
ENV PUPPETEER_SKIP_DOWNLOAD=true PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
RUN npm ci --omit=dev
COPY . .
ENV HOST=0.0.0.0 DATA_DIR=/data PORT=4173 PREVIEW_PORT=4174
ENV CHROME_EXECUTABLE_PATH=/usr/bin/chromium PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium CHROME_PATH=/usr/bin/chromium
EXPOSE 4173 4174
ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "src/server.js"]
