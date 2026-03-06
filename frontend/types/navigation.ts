export type RootStackParamList = {
  AnimatedWelcome: undefined
  RoleSelect: undefined
  Login: { role: "user" | "owner"; isRegistering?: boolean }
  OwnerEmailLogin: undefined
  Welcome: undefined
  OwnerWelcome: undefined
  Profile: undefined
  UserProfile: { userId: string; username: string }
  PostUpload: { ownerId?: string }
  PostFeed: { postId: string; ownerId: string }
  PostView: { postId: string }
  Chat: { userId: string; username: string }
  ChatList: undefined
  ChatConversation: { chatId: string; participantName: string }
  FollowersFollowing: { ownerId: string; profileName: string; initialTab: 'followers' | 'following' }
  Notifications: undefined
  Search: undefined
  OwnerSearch: undefined
  Otp: {
    phone: string
    role: "user" | "owner"
    username: string
    email: string
    password: string
    confirmPassword: string
    gst?: string
  }
  OwnerDetails: {
    phone: string
    role: "owner"
    gst: string
  }
  TurfProfileView: {
    ownerId?: string
  }
  CreateSlots: undefined
  SlotDashboard: undefined
  OwnerSlots: undefined
  CustomRules: undefined
  ManageSports: undefined
  BookingPolicy: undefined
  BookSlots: { ownerId: string }
}
