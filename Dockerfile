FROM oven/bun:1.3.10-slim AS build
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY . .
RUN bun run build

# The server only uses what is built into Bun, so there is no node_modules here.
FROM oven/bun:1.3.10-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3017 DATA_DIR=/data
COPY package.json ./
COPY src/server ./src/server
COPY src/shared ./src/shared
COPY --from=build /app/dist ./dist
RUN mkdir /data && chown bun:bun /data
USER bun
EXPOSE 3017
CMD ["bun", "src/server/index.ts"]
