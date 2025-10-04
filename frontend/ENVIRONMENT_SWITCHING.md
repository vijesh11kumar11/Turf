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

## iOS App Transport Security (ATS) and media URLs

- Prefer HTTPS for all API and media endpoints in production. If your backend serves media over HTTP, images/videos may fail to load on iOS due to ATS.
- This app uses a helper (`utils/media.resolveMediaUrl`) that upgrades http→https for iOS in production when possible and prefixes relative paths with `EXPO_PUBLIC_API_BASE_URL`.
- For local/dev over HTTP, you can allow insecure loads in app.json. Consider guarding this per environment and restrict to dev only:

```jsonc
// app.json (dev-only suggestion)
{
   "expo": {
      "ios": {
         "infoPlist": {
            "NSAppTransportSecurity": {
               "NSAllowsArbitraryLoads": true,
               // Or target specific domains instead of arbitrary
               // "NSExceptionDomains": {
               //   "192.168.1.100": { "NSIncludesSubdomains": true, "NSTemporaryExceptionAllowsInsecureHTTPLoads": true }
               // }
            }
         }
      }
   }
}
```

Best practice is to use HTTPS everywhere for production builds and keep any ATS relaxations limited to development.
