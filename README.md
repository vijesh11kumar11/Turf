# Football Turf Booking App

A complete football turf booking system built with React Native (frontend) and Node.js (backend). This application supports web, Android, and iOS platforms.

## 🏟️ Features

- **Cross-platform Support**: Web, Android, and iOS from a single codebase
- **User Authentication**: Secure login and registration
- **Turf Browsing**: Browse available football turfs with details
- **Booking System**: Real-time booking with availability checking
- **Payment Integration**: Secure payment processing
- **User Dashboard**: Manage bookings and profile
- **Admin Panel**: Manage turfs, bookings, and users

## 🚀 Tech Stack

### Frontend
- **React Native** with Expo
- **JavaScript** (ES6+)
- **Expo CLI** for development and deployment
- **React Navigation** for navigation
- **Expo Status Bar** for status bar styling

### Backend
- **Node.js**
- **Express.js**
- **MongoDB** (planned)
- **JWT Authentication** (planned)
- **Payment Gateway Integration** (planned)

## 📁 Project Structure

```
football-turf/
├── frontend/           # React Native Expo app
│   ├── App.js         # Main app component
│   ├── index.js       # Entry point
│   ├── package.json   # Frontend dependencies
│   └── assets/        # Images, fonts, etc.
├── backend/           # Node.js backend
│   ├── server.js      # Main server file
│   └── server.txt     # Server notes
├── .gitignore         # Git ignore rules
└── README.md          # Project documentation
```

## 🛠️ Installation & Setup

### Prerequisites
- Node.js (v16 or higher)
- npm or yarn
- Expo CLI (`npm install -g @expo/cli`)
- Git

### Frontend Setup

1. Navigate to the frontend directory:
   ```bash
   cd frontend
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Start the development server:
   ```bash
   npm run web      # For web development
   npm run android  # For Android (requires Android Studio)
   npm run ios      # For iOS (requires macOS and Xcode)
   ```

4. For mobile testing, install Expo Go app and scan the QR code

### Backend Setup

1. Navigate to the backend directory:
   ```bash
   cd backend
   ```

2. Install dependencies (when added):
   ```bash
   npm install
   ```

3. Start the server:
   ```bash
   npm start
   ```

## 📱 Development

### Running the Frontend

- **Web**: `npm run web` - Opens at http://localhost:8081 (by default)
- **Android**: `npm run android` - Requires Android emulator or device
- **iOS**: `npm run ios` - Requires macOS and iOS simulator
- **Expo Go**: Scan QR code with Expo Go app for physical device testing

### Environment Configuration

The frontend uses environment variables for configuration. Copy `.env.example` to `.env` and update the values:

```bash
cd frontend
cp .env.example .env
```

Update the API URL in `.env`:
```
EXPO_PUBLIC_API_BASE_URL=http://your-backend-url:5000
EXPO_PUBLIC_API_TIMEOUT=10000
EXPO_PUBLIC_NODE_ENV=development
```

For production deployment, update `.env.production` with your production API URL.

### Available Scripts

#### Frontend
- `npm start` - Start Expo development server
- `npm run web` - Start web development server
- `npm run android` - Start Android development
- `npm run ios` - Start iOS development

## 🎯 Planned Features

- [ ] User Authentication (Login/Register)
- [ ] Turf Listing and Search
- [ ] Booking Calendar
- [ ] Payment Integration
- [ ] User Profile Management
- [ ] Admin Dashboard
- [ ] Push Notifications
- [ ] Reviews and Ratings
- [ ] Location-based Search
- [ ] Real-time Chat Support

## 🤝 Contributing

## 🔤 Case-Insensitive Username Migration & Suggestions

To enforce case-insensitive uniqueness of usernames and provide friendly suggestions, the backend introduces a shadow field `usernameLower` and related tooling.

### Why
Previously `User.username` was unique but case-sensitive, allowing duplicates like `Vijesh` and `vijesh`. We now:
1. Store `usernameLower = username.toLowerCase()` on every save.
2. Add a unique index on `usernameLower` (after cleaning legacy data).
3. Provide suggestion generation when a username is taken (e.g., `vijesh1`, `vijesh123`, `vijesh7`).

### Migration Steps
1. (Dry run) Identify duplicates & missing lower values:
   ```bash
   DRY_RUN=1 MONGODB_URI="mongodb://localhost:27017/football" node backend/scripts/migrate_backfill_usernameLower.js
   ```
2. Fix any reported duplicate groups manually (choose canonical casing, rename or merge others).
3. Apply updates:
   ```bash
   MONGODB_URI="mongodb://localhost:27017/football" node backend/scripts/migrate_backfill_usernameLower.js
   ```
4. Create unique index (after duplicates resolved):
   ```js
   db.users.createIndex({ usernameLower: 1 }, { unique: true, name: 'usernameLower_1' })
   ```
5. Verify:
   ```js
   db.users.countDocuments({ usernameLower: { $exists: false } }) // should be 0
   db.users.getIndexes()
   ```

### Automatic Duplicate Fix (Optional)
An upcoming script `migrate_fix_username_duplicates.js` can auto-rename conflicts by appending numeric suffixes (e.g., `vijesh`, `vijesh1`, `vijesh2`). Only use if bulk automatic resolution is acceptable for your UX.

### Username Suggestions
`GET /auth/check-username/:username` now returns:
```json
{ "available": false, "suggestions": ["vijesh1","vijesh7","vijesh123"] }
```
If available:
```json
{ "available": true }
```
Front-end can present suggestions as tappable chips; user may still type a custom value.

### Rollback
If an emergency rollback is required:
```js
db.users.dropIndex('usernameLower_1')
```
Then remove/ignore the migration scripts. (Not recommended unless critical.)


1. Fork the repository
2. Create your feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 📞 Contact

For any questions or suggestions, please reach out to the development team.

---

**Note**: This project is currently in development. Features and documentation will be updated as the project progresses.
