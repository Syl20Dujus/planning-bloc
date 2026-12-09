FROM node:22-alpine
RUN corepack enable
WORKDIR /app
COPY . .
RUN pnpm install --frozen-lockfile --filter @planning/web...
EXPOSE 5173
CMD ["pnpm", "--filter", "@planning/web", "dev", "--host", "0.0.0.0"]
