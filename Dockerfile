# One Dockerfile, two images:
#   api  the backend (Node 24), run by compose on port 3000 inside the compose network only
#   web  the static app served by an unprivileged nginx on port 8080, which also proxies /api to the api
# `web` is the last stage, so a plain `docker build .` still builds the web image.
# The repo is a pnpm-workspaces monorepo. The builds call each workspace's own scripts, so
# they do not depend on Turborepo.

FROM node:24-alpine AS build
RUN npm install -g pnpm@12.23.0
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/
COPY apps/api/package.json apps/api/
COPY apps/testpage/package.json apps/testpage/
COPY packages/core/package.json packages/core/
COPY packages/contract/package.json packages/contract/
COPY packages/db/package.json packages/db/
COPY packages/voice/package.json packages/voice/
RUN pnpm install --frozen-lockfile --ignore-scripts --filter '@kaabil/web...' --filter '@kaabil/testpage...'
COPY . .
RUN pnpm --filter @kaabil/web run build && pnpm --filter @kaabil/testpage run build

# The backend runs its TypeScript directly (tsx), so there is no compile step to keep in sync.
FROM node:24-alpine AS api
RUN npm install -g pnpm@12.23.0
WORKDIR /app
ENV NODE_ENV=production
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/
COPY apps/api/package.json apps/api/
COPY apps/testpage/package.json apps/testpage/
COPY packages/core/package.json packages/core/
COPY packages/contract/package.json packages/contract/
COPY packages/db/package.json packages/db/
COPY packages/voice/package.json packages/voice/
RUN pnpm install --frozen-lockfile --prod --ignore-scripts --filter '@kaabil/api...'
COPY packages packages
COPY apps/api apps/api
USER node
# pnpm links tsx into apps/api/node_modules only, so start from there for --import to find it.
WORKDIR /app/apps/api
EXPOSE 3000
CMD ["node", "--import", "tsx", "src/server.ts"]

FROM nginxinc/nginx-unprivileged:1.27-alpine AS web
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/web/dist /usr/share/nginx/html
# The plain test page (a family phone and the person's phone, on the real backend) lives next to the app.
COPY --from=build /app/apps/testpage/dist /usr/share/nginx/html/test
EXPOSE 8080
