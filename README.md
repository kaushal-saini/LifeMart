# LifeMart - Blood & Organ Donor Platform

A production-ready platform connecting blood and organ donors with patients in real-time.

## Features
- Real-time donor matching
- Emergency request system
- Secure communication
- Location-based search
- Admin verification system
- GDPR compliant

## Tech Stack
- Frontend: React.js + Tailwind CSS
- Backend: Node.js + Express
- Database: PostgreSQL
- Maps: Google Maps API
- Authentication: JWT + OTP

## Quick Start

### Prerequisites
- Node.js 18+
- PostgreSQL 14+
- Google Maps API key

### Installation
```bash
# Clone and setup
cd lifemart
npm install

# Setup database
createdb lifemart
npm run db:migrate

# Start development
npm run dev
```

### Environment Variables
```
DATABASE_URL=postgresql://user:pass@localhost:5432/lifemart
JWT_SECRET=your-jwt-secret
GOOGLE_MAPS_API_KEY=your-maps-key
SMTP_HOST=smtp.gmail.com
SMTP_USER=your-email
SMTP_PASS=your-password
```

## Project Structure
```
lifemart/
├── client/          # React frontend
├── server/          # Express backend
├── database/        # Schema & migrations
├── docs/           # API documentation
└── deployment/     # Docker & deployment configs
```

## Security Features
- Password hashing (bcrypt)
- JWT authentication
- Rate limiting
- Input validation
- SQL injection prevention
- XSS protection
- CSRF protection

## Legal Compliance
- GDPR compliant data handling
- Explicit consent mechanisms
- Data encryption at rest/transit
- Audit logging
- Right to deletion

## License
MIT License