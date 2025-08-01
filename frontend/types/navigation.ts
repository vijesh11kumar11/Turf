export type RootStackParamList = {
  AnimatedWelcome: undefined
  RoleSelect: undefined
  Login: { role: "user" | "owner" }
  Welcome: undefined
  Profile: undefined
  UserProfile: { userId: string; username: string }
  PostUpload: undefined
  Chat: { userId: string; username: string }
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
    ownerId: string
  }
}
