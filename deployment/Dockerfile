# Multi-stage build for production optimization
FROM node:18-alpine AS builder

# Set working directory
WORKDIR /app

# Copy package files
COPY package*.json ./
COPY client/package*.json ./client/
COPY server/package*.json ./server/

# Install dependencies
RUN npm ci --only=production

# Build client
WORKDIR /app/client
COPY client/ ./
RUN npm ci --only=production && npm run build

# Build server
WORKDIR /app/server
COPY server/ ./
RUN npm ci --only=production

# Production stage
FROM node:18-alpine AS production

# Create app user for security
RUN addgroup -g 1001 -S nodejs
RUN adduser -S lifemart -u 1001

# Set working directory
WORKDIR /app

# Copy built application
COPY --from=builder --chown=lifemart:nodejs /app/server ./server
COPY --from=builder --chown=lifemart:nodejs /app/client/build ./client/build
COPY --chown=lifemart:nodejs database/ ./database/

# Create uploads directory
RUN mkdir -p /app/server/uploads && chown lifemart:nodejs /app/server/uploads

# Switch to non-root user
USER lifemart

# Set working directory to server
WORKDIR /app/server

# Expose port
EXPOSE 5000

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "require('http').get('http://localhost:5000/health', (res) => { process.exit(res.statusCode === 200 ? 0 : 1) })"

# Start the application
CMD ["npm", "start"]