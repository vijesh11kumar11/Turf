# Environment Configuration Guide

This guide explains how to configure environment variables for the Football Turf Booking App.

## Frontend Configuration

### Environment Files

The frontend supports multiple environment configurations:

- `.env` - Development environment (default)
- `.env.production` - Production environment
- `.env.staging` - Staging environment
- `.env.example` - Template file with all available variables

### Available Environment Variables

| Variable | Description | Default | Required |
|----------|-------------|---------|----------|
| `EXPO_PUBLIC_API_BASE_URL` | Backend API base URL | `http://localhost:5000` | Yes |
| `EXPO_PUBLIC_API_TIMEOUT` | API request timeout in milliseconds | `10000` | No |
| `EXPO_PUBLIC_NODE_ENV` | Environment mode | `development` | No |

### Setting Up Environment Variables

1. **Copy the example file:**
   ```bash
   cd frontend
   cp .env.example .env
   ```

2. **Update the values in `.env`:**
   ```env
   EXPO_PUBLIC_API_BASE_URL=http://localhost:5000
   EXPO_PUBLIC_API_TIMEOUT=10000
   EXPO_PUBLIC_NODE_ENV=development
   ```

3. **For different environments:**
   - Development: Use `.env`
   - Production: Update `.env.production`
   - Staging: Update `.env.staging`

### Important Notes

- In Expo/React Native, environment variables must be prefixed with `EXPO_PUBLIC_` to be accessible in client-side code
- Environment variables are read at build time, not runtime
- Never commit `.env` files to version control (they're in `.gitignore`)
- Always update `.env.example` when adding new variables

## Backend Configuration

The backend uses a `.env` file for configuration:

```env
MONGODB_URI=mongodb://127.0.0.1:27017/football-turf-db
JWT_SECRET=your-secret-key
PORT=5000
```

## Usage in Code

### Frontend

```typescript
import { API_BASE_URL, API_TIMEOUT } from '../config/env';

// Use the environment variables
const response = await axios.get(`${API_BASE_URL}/api/data`);
```

### Switching Environments

The app automatically detects the environment:
- Development: When `__DEV__` is true (default in development)
- Production: When building for production
- Custom: Can be overridden with `EXPO_PUBLIC_NODE_ENV`

## Network Connectivity

### For Expo Go Testing

When testing with Expo Go on a physical device:

1. **Find your computer's IP address:**
   - Windows: `ipconfig`
   - macOS/Linux: `ifconfig`

2. **Update your `.env` file:**
   ```env
   EXPO_PUBLIC_API_BASE_URL=http://192.168.1.100:5000
   ```

3. **Ensure your backend is accessible:**
   - Backend should listen on `0.0.0.0:5000` not just `localhost:5000`
   - Firewall should allow connections on port 5000

### For Production

Update `.env.production` with your production API URL:
```env
EXPO_PUBLIC_API_BASE_URL=https://api.yourdomain.com
EXPO_PUBLIC_API_TIMEOUT=15000
EXPO_PUBLIC_NODE_ENV=production
```

## Troubleshooting

### Common Issues

1. **"Network Error" on device:**
   - Check if API_BASE_URL uses your computer's IP instead of localhost
   - Ensure backend is running and accessible
   - Check firewall settings

2. **Environment variables not working:**
   - Ensure variables are prefixed with `EXPO_PUBLIC_`
   - Restart the development server after changing .env files
   - Check for typos in variable names

3. **CORS errors:**
   - Ensure backend CORS configuration includes your frontend URL
   - Check if backend is running on the expected port

### Testing Configuration

You can test your configuration by adding this to any component:

```typescript
import { API_BASE_URL } from '../config/env';

console.log('Current API URL:', API_BASE_URL);
```
