FROM node:22-alpine
RUN corepack enable
WORKDIR /app
COPY . .
RUN pnpm install --frozen-lockfile --filter @planning/api...
EXPOSE 3000
CMD ["pnpm", "--filter", "@planning/api", "start"]
