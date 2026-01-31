# LifeMart API Documentation

## Base URL
```
http://localhost:5000/api
```

## Authentication
All protected endpoints require a Bearer token in the Authorization header:
```
Authorization: Bearer <jwt_token>
```

## Endpoints

### Authentication

#### POST /auth/register
Register a new user.

**Request Body:**
```json
{
  "email": "user@example.com",
  "password": "password123",
  "phone": "+1234567890",
  "role": "donor" // or "requester"
}
```

**Response:**
```json
{
  "message": "User registered successfully. Please verify your email.",
  "user": {
    "id": 1,
    "email": "user@example.com",
    "role": "donor"
  }
}
```

#### POST /auth/login
Login user.

**Request Body:**
```json
{
  "email": "user@example.com",
  "password": "password123"
}
```

**Response:**
```json
{
  "token": "jwt_token_here",
  "user": {
    "id": 1,
    "email": "user@example.com",
    "role": "donor",
    "isVerified": true
  }
}
```

#### POST /auth/send-otp
Send OTP for verification or password reset.

**Request Body:**
```json
{
  "email": "user@example.com",
  "purpose": "verification" // or "password_reset"
}
```

#### POST /auth/verify-otp
Verify OTP.

**Request Body:**
```json
{
  "email": "user@example.com",
  "token": "123456",
  "purpose": "verification"
}
```

#### GET /auth/me
Get current user information. (Protected)

### Donors

#### POST /donors/profile
Create donor profile. (Protected - Donor only)

**Request Body:**
```json
{
  "firstName": "John",
  "lastName": "Doe",
  "dateOfBirth": "1990-01-01",
  "gender": "male",
  "bloodGroup": "O+",
  "donorType": "both",
  "address": "123 Main St",
  "city": "New York",
  "state": "NY",
  "country": "USA",
  "postalCode": "10001",
  "latitude": 40.7128,
  "longitude": -74.0060,
  "emergencyContactName": "Jane Doe",
  "emergencyContactPhone": "+1234567890"
}
```

#### GET /donors/profile
Get donor profile. (Protected - Donor only)

#### PUT /donors/profile
Update donor profile. (Protected - Donor only)

#### PUT /donors/medical-info
Update medical information. (Protected - Donor only)

**Request Body:**
```json
{
  "weightKg": 70.5,
  "heightCm": 175,
  "medicalConditions": ["diabetes"],
  "medications": ["insulin"],
  "allergies": ["peanuts"],
  "lastDonationDate": "2023-01-01",
  "eligibleOrgans": ["kidney", "liver"]
}
```

#### PUT /donors/availability
Update availability status. (Protected - Donor only)

**Request Body:**
```json
{
  "isAvailable": true,
  "availabilityType": "normal", // "normal", "emergency_only", "unavailable"
  "availableUntil": "2024-12-31T23:59:59Z",
  "notes": "Available weekends only"
}
```

#### GET /donors/search
Search for donors. (Protected - Requester/Admin only)

**Query Parameters:**
- `bloodGroup`: Blood group to search for
- `organType`: Organ type to search for
- `latitude`: Requester latitude
- `longitude`: Requester longitude
- `radius`: Search radius in km (default: 50)
- `urgency`: Request urgency level
- `limit`: Number of results (default: 20)

### Requests

#### POST /requests
Create donation request. (Protected - Requester only)

**Request Body:**
```json
{
  "requestType": "blood", // or "organ"
  "bloodGroup": "O+", // required for blood requests
  "organType": "kidney", // required for organ requests
  "urgency": "emergency", // "normal", "urgent", "emergency"
  "patientName": "Patient Name",
  "hospitalName": "Hospital Name",
  "hospitalAddress": "Hospital Address",
  "hospitalLatitude": 40.7128,
  "hospitalLongitude": -74.0060,
  "contactPhone": "+1234567890",
  "description": "Additional details"
}
```

#### GET /requests/my-requests
Get user's requests. (Protected - Requester only)

**Query Parameters:**
- `status`: Filter by status
- `limit`: Number of results (default: 20)
- `offset`: Pagination offset (default: 0)

#### GET /requests/active/nearby
Get nearby active requests for donors. (Protected - Donor only)

**Query Parameters:**
- `latitude`: Donor latitude
- `longitude`: Donor longitude
- `radius`: Search radius in km (default: 50)
- `limit`: Number of results (default: 20)

#### PUT /requests/:id/status
Update request status. (Protected - Requester/Admin only)

**Request Body:**
```json
{
  "status": "fulfilled" // "active", "fulfilled", "expired", "cancelled"
}
```

### Matches

#### GET /matches/request/:requestId
Get matches for a request. (Protected - Requester/Admin only)

#### GET /matches/donor/my-matches
Get matches for current donor. (Protected - Donor only)

#### PUT /matches/:matchId/respond
Respond to a match. (Protected - Donor only)

**Request Body:**
```json
{
  "status": "accepted" // "accepted", "declined"
}
```

#### PUT /matches/:matchId/contact
Mark donor as contacted. (Protected - Requester only)

### Messages

#### POST /messages
Send a message. (Protected)

**Request Body:**
```json
{
  "matchId": 1,
  "messageText": "Hello, I can help with the donation."
}
```

#### GET /messages/match/:matchId
Get messages for a match. (Protected)

#### GET /messages/conversations
Get user's conversations. (Protected)

#### PUT /messages/match/:matchId/read
Mark messages as read. (Protected)

#### GET /messages/unread-count
Get unread message count. (Protected)

### Admin

#### GET /admin/dashboard
Get admin dashboard data. (Protected - Admin only)

#### GET /admin/users
Get all users with pagination. (Protected - Admin only)

**Query Parameters:**
- `role`: Filter by role
- `verified`: Filter by verification status
- `active`: Filter by active status
- `search`: Search term
- `limit`: Number of results (default: 20)
- `offset`: Pagination offset (default: 0)

#### PUT /admin/users/:userId/status
Update user status. (Protected - Admin only)

**Request Body:**
```json
{
  "isActive": true,
  "isVerified": true
}
```

#### GET /admin/verification-requests
Get verification requests. (Protected - Admin only)

#### PUT /admin/verification-requests/:requestId
Process verification request. (Protected - Admin only)

**Request Body:**
```json
{
  "status": "approved", // "approved", "rejected"
  "adminNotes": "Verification completed"
}
```

## Error Responses

All endpoints return errors in the following format:

```json
{
  "error": "Error message",
  "details": ["Additional error details"] // Optional
}
```

## Status Codes

- `200` - Success
- `201` - Created
- `400` - Bad Request
- `401` - Unauthorized
- `403` - Forbidden
- `404` - Not Found
- `409` - Conflict
- `500` - Internal Server Error

## Rate Limiting

API requests are limited to 100 requests per 15-minute window per IP address.