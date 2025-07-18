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
