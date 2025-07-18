# Quick Environment Switching Scripts

## Development Environment
```bash
# Copy development environment
cp .env.example .env
# Edit the .env file to use localhost
```

## Production Environment
```bash
# Copy production environment
cp .env.production .env
# Or create a production build
npm run build:production
```

## Staging Environment
```bash
# Copy staging environment
cp .env.staging .env
```

## For Physical Device Testing (Expo Go)

1. Find your computer's IP address:
   ```bash
   # Windows
   ipconfig | findstr "IPv4"
   
   # macOS/Linux
   ifconfig | grep "inet "
   ```

2. Update your `.env` file:
   ```env
   EXPO_PUBLIC_API_BASE_URL=http://192.168.1.100:5000  # Replace with your IP
   ```

3. Restart Expo development server:
   ```bash
   npm start
   ```
