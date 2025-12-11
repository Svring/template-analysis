# syntax=docker/dockerfile:1.7
FROM oven/bun:1-slim

WORKDIR /app

# Install git, curl, and CA certificates (needed for repo cloning and healthcheck)
RUN apt-get update && \
  apt-get install -y --no-install-recommends \
  git \
  curl \
  ca-certificates \
  && rm -rf /var/lib/apt/lists/*

# Copy package files
COPY package.json bun.lock* ./

# Install dependencies
RUN bun install --frozen-lockfile --production

# Copy source code
COPY . .

# Non-root user (best practice)
RUN groupadd -r -g 1001 bunuser && \
  useradd -r -u 1001 -g bunuser bunuser && \
  chown -R bunuser:bunuser /app

USER bunuser

# Healthcheck - check if API is responding
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD curl -f http://localhost:9527/ || exit 1

EXPOSE 9527

# Run the Hono API server with Bun
CMD ["bun", "run", "src/app.ts"]
