export type RootStackParamList = {
  RoleSelect: undefined;
  Login: { role: 'user' | 'owner' };
  Otp: { phone: string; role: 'user' | 'owner'; gst?: string; username?: string; email?: string; password?: string; confirmPassword?: string };
  Welcome: undefined;
  OwnerDetails: { phone: string; role: 'owner'; gst?: string };
  TurfProfileView: { ownerId: string }; // ✅ updated
  PostUpload: undefined; // ✅ new route for post upload
  Profile: undefined; // Add Profile screen here
};
