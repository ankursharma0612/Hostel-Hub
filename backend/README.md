# Hostel Management System - Backend API

Node.js/Express backend API server for the Hostel Management System.

## 🚀 Quick Start

### Prerequisites

- Node.js (v16 or higher)
- MySQL (v8.0 or higher)
- npm or yarn

### Installation

1. **Install dependencies**
   ```bash
   cd backend
   npm install
   ```

2. **Set up environment variables**
   ```bash
   cp .env.example .env
   ```
   
   Edit `.env` and configure:
   - Database credentials
   - JWT secret
   - Port number

3. **Set up database**
   ```bash
   # From project root
   mysql -u root -p
   CREATE DATABASE hostel_management;
   
   # Import schema
   mysql -u root -p hostel_management < ../database/schema.sql
   
   # Import sample data
   mysql -u root -p hostel_management < ../database/sample_data.sql
   ```

4. **Start the server**
   ```bash
   # Development (with auto-reload)
   npm run dev
   
   # Production
   npm start
   ```

The server will start on `http://localhost:3000`

## 📡 API Endpoints

### Authentication
- `POST /api/auth/login` - Login
- `GET /api/auth/me` - Get current user

### Students
- `GET /api/students` - Get all students
- `GET /api/students/search?query=...` - Search students
- `GET /api/students/:id` - Get student by ID
- `POST /api/students` - Create student
- `PUT /api/students/:id` - Update student

### Rooms
- `GET /api/rooms` - Get all rooms
- `GET /api/rooms/vacant` - Get vacant rooms
- `GET /api/rooms/:id` - Get room by ID
- `POST /api/rooms` - Create room
- `PUT /api/rooms/:id` - Update room

### Allocations
- `GET /api/allocations` - Get all allocations
- `POST /api/allocations` - Create allocation
- `PUT /api/allocations/:id/approve` - Approve allocation

### Fees
- `GET /api/fees/structure` - Get fee structure
- `GET /api/fees/students/:student_id/dues` - Get pending dues
- `GET /api/fees/students/:student_id/history` - Get payment history
- `POST /api/fees/pay` - Make payment

## 🔐 Authentication

All protected routes require a JWT token in the Authorization header:

```
Authorization: Bearer <token>
```

## 🛠️ Development

### Project Structure

```
backend/
├── config/
│   └── database.js       # Database connection
├── controllers/          # Route controllers
├── middleware/           # Auth, error handling
├── routes/              # API routes
├── server.js            # Main server file
└── package.json
```

### Environment Variables

See `.env.example` for all required variables.

## 📝 Notes

- Password hashing uses bcryptjs
- JWT tokens expire in 7 days (configurable)
- Database uses connection pooling
- CORS is configured for frontend origin

