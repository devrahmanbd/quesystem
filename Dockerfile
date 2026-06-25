# ---------- Build stage ----------
FROM oven/bun:1.1-alpine AS build
WORKDIR /app

# Public (build-time) env — must be passed at `docker build` time
ARG VITE_SUPABASE_URL
ARG VITE_SUPABASE_PUBLISHABLE_KEY
ARG VITE_SUPABASE_PROJECT_ID
ENV VITE_SUPABASE_URL=$VITE_SUPABASE_URL \
    VITE_SUPABASE_PUBLISHABLE_KEY=$VITE_SUPABASE_PUBLISHABLE_KEY \
    VITE_SUPABASE_PROJECT_ID=$VITE_SUPABASE_PROJECT_ID

COPY package.json bun.lock* bun.lockb* ./
RUN bun install --frozen-lockfile || bun install

COPY . .
RUN bun run build

# ---------- Runtime stage ----------
FROM oven/bun:1.1-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production PORT=3000
RUN addgroup -S app && adduser -S app -G app

COPY --from=build /app/.output ./.output
COPY --from=build /app/package.json ./package.json

USER app
EXPOSE 3000
CMD ["bun", "run", ".output/server/index.mjs"]
