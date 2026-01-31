# LifeMart Deployment Guide

## Prerequisites

- Node.js 18+ 
- PostgreSQL 14+
- Google Maps API Key
- SMTP Email Service (Gmail, SendGrid, etc.)
- Domain name (for production)

## Local Development Setup

### 1. Clone and Install Dependencies

```bash
git clone <repository-url>
cd lifemart
npm run install:all
```

### 2. Database Setup

```bash
# Create PostgreSQL database
createdb lifemart

# Set environment variables
cp server/.env.example server/.env
# Edit server/.env with your database credentials
```

### 3. Environment Configuration

**Server (.env):**
```env
DATABASE_URL=postgresql://postgres:password@localhost:5432/lifemart
JWT_SECRET=your-super-secret-jwt-key-change-this-in-production
PORT=5000
NODE_ENV=development
CLIENT_URL=http://localhost:3000
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-app-password
GOOGLE_MAPS_API_KEY=your-google-maps-api-key
```

**Client (.env):**
```env
REACT_APP_API_URL=http://localhost:5000/api
REACT_APP_GOOGLE_MAPS_API_KEY=your-google-maps-api-key
```

### 4. Database Migration

```bash
npm run db:migrate
npm run db:seed  # Optional: Load sample data
```

### 5. Start Development

```bash
npm run dev
```

Access the application:
- Frontend: http://localhost:3000
- Backend API: http://localhost:5000

## Production Deployment

### Option 1: Docker Deployment

#### 1. Create Docker Files

**Dockerfile (root):**
```dockerfile
# Multi-stage build
FROM node:18-alpine AS builder

# Build client
WORKDIR /app/client
COPY client/package*.json ./
RUN npm ci --only=production
COPY client/ ./
RUN npm run build

# Build server
WORKDIR /app/server
COPY server/package*.json ./
RUN npm ci --only=production
COPY server/ ./

# Production stage
FROM node:18-alpine AS production
WORKDIR /app

# Copy server files
COPY --from=builder /app/server ./server
# Copy built client files
COPY --from=builder /app/client/build ./client/build

# Copy database files
COPY database/ ./database/

WORKDIR /app/server
EXPOSE 5000

CMD ["npm", "start"]
```

**docker-compose.yml:**
```yaml
version: '3.8'

services:
  postgres:
    image: postgres:14-alpine
    environment:
      POSTGRES_DB: lifemart
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: ${DB_PASSWORD}
    volumes:
      - postgres_data:/var/lib/postgresql/data
    ports:
      - "5432:5432"

  app:
    build: .
    ports:
      - "5000:5000"
    environment:
      DATABASE_URL: postgresql://postgres:${DB_PASSWORD}@postgres:5432/lifemart
      JWT_SECRET: ${JWT_SECRET}
      NODE_ENV: production
      SMTP_HOST: ${SMTP_HOST}
      SMTP_USER: ${SMTP_USER}
      SMTP_PASS: ${SMTP_PASS}
      GOOGLE_MAPS_API_KEY: ${GOOGLE_MAPS_API_KEY}
    depends_on:
      - postgres
    volumes:
      - ./uploads:/app/server/uploads

  nginx:
    image: nginx:alpine
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./nginx.conf:/etc/nginx/nginx.conf
      - ./ssl:/etc/nginx/ssl
    depends_on:
      - app

volumes:
  postgres_data:
```

#### 2. Deploy with Docker

```bash
# Set environment variables
export DB_PASSWORD=your-db-password
export JWT_SECRET=your-jwt-secret
export SMTP_HOST=smtp.gmail.com
export SMTP_USER=your-email@gmail.com
export SMTP_PASS=your-app-password
export GOOGLE_MAPS_API_KEY=your-api-key

# Deploy
docker-compose up -d

# Run migrations
docker-compose exec app npm run db:migrate
```

### Option 2: Traditional Server Deployment

#### 1. Server Setup (Ubuntu/CentOS)

```bash
# Install Node.js
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt-get install -y nodejs

# Install PostgreSQL
sudo apt-get install postgresql postgresql-contrib

# Install PM2 for process management
sudo npm install -g pm2
```

#### 2. Application Deployment

```bash
# Clone repository
git clone <repository-url>
cd lifemart

# Install dependencies
npm run install:all

# Build client
cd client && npm run build && cd ..

# Set up environment
cp server/.env.example server/.env
# Edit server/.env with production values

# Run database migrations
npm run db:migrate

# Start with PM2
pm2 start server/index.js --name "lifemart-api"
pm2 startup
pm2 save
```

#### 3. Nginx Configuration

```nginx
server {
    listen 80;
    server_name yourdomain.com;
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl http2;
    server_name yourdomain.com;

    ssl_certificate /path/to/ssl/cert.pem;
    ssl_certificate_key /path/to/ssl/private.key;

    # Serve React app
    location / {
        root /path/to/lifemart/client/build;
        try_files $uri $uri/ /index.html;
    }

    # API proxy
    location /api {
        proxy_pass http://localhost:5000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }
}
```

### Option 3: Cloud Platform Deployment

#### Heroku Deployment

1. **Prepare for Heroku:**

```bash
# Install Heroku CLI
npm install -g heroku

# Login and create app
heroku login
heroku create lifemart-app

# Add PostgreSQL addon
heroku addons:create heroku-postgresql:hobby-dev

# Set environment variables
heroku config:set JWT_SECRET=your-jwt-secret
heroku config:set NODE_ENV=production
heroku config:set SMTP_HOST=smtp.gmail.com
heroku config:set SMTP_USER=your-email@gmail.com
heroku config:set SMTP_PASS=your-app-password
heroku config:set GOOGLE_MAPS_API_KEY=your-api-key
```

2. **Create Procfile:**

```
web: cd server && npm start
release: cd server && npm run db:migrate
```

3. **Deploy:**

```bash
git add .
git commit -m "Deploy to Heroku"
git push heroku main
```

#### AWS/DigitalOcean Deployment

Similar to traditional server deployment but using cloud instances.

## Security Checklist

### Production Security

- [ ] Use strong JWT secret (32+ characters)
- [ ] Enable HTTPS/SSL certificates
- [ ] Set secure environment variables
- [ ] Configure firewall rules
- [ ] Enable database encryption
- [ ] Set up regular backups
- [ ] Configure rate limiting
- [ ] Enable CORS properly
- [ ] Use secure headers (helmet.js)
- [ ] Regular security updates

### Database Security

- [ ] Use strong database passwords
- [ ] Restrict database access
- [ ] Enable connection encryption
- [ ] Regular database backups
- [ ] Monitor database logs

### Application Security

- [ ] Input validation on all endpoints
- [ ] SQL injection prevention
- [ ] XSS protection
- [ ] CSRF protection
- [ ] File upload restrictions
- [ ] Audit logging enabled

## Monitoring and Maintenance

### Health Checks

```bash
# API health check
curl https://yourdomain.com/api/health

# Database connection check
curl https://yourdomain.com/api/auth/me
```

### Log Management

```bash
# PM2 logs
pm2 logs lifemart-api

# Database logs
sudo tail -f /var/log/postgresql/postgresql-14-main.log
```

### Backup Strategy

```bash
# Database backup
pg_dump lifemart > backup_$(date +%Y%m%d_%H%M%S).sql

# Automated backup script
#!/bin/bash
BACKUP_DIR="/backups"
DATE=$(date +%Y%m%d_%H%M%S)
pg_dump lifemart > $BACKUP_DIR/lifemart_$DATE.sql
find $BACKUP_DIR -name "lifemart_*.sql" -mtime +7 -delete
```

## Performance Optimization

### Database Optimization

- Enable connection pooling
- Add proper indexes
- Regular VACUUM and ANALYZE
- Monitor slow queries

### Application Optimization

- Enable gzip compression
- Use CDN for static assets
- Implement caching strategies
- Optimize API responses
- Monitor memory usage

### Frontend Optimization

- Code splitting
- Lazy loading
- Image optimization
- Bundle size optimization
- Service worker for caching

## Troubleshooting

### Common Issues

1. **Database Connection Issues:**
   - Check DATABASE_URL format
   - Verify PostgreSQL is running
   - Check firewall settings

2. **Email Not Sending:**
   - Verify SMTP credentials
   - Check email provider settings
   - Enable "Less secure apps" for Gmail

3. **API Errors:**
   - Check server logs
   - Verify environment variables
   - Check rate limiting

4. **Frontend Build Issues:**
   - Clear node_modules and reinstall
   - Check Node.js version compatibility
   - Verify environment variables

### Support

For deployment issues or questions:
- Check the logs first
- Review environment configuration
- Verify all dependencies are installed
- Contact support with specific error messages