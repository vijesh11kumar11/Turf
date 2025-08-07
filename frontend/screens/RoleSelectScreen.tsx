import { View, Text, StyleSheet, TouchableOpacity, Dimensions, StatusBar, ScrollView, Alert } from "react-native"
import { useNavigation } from "@react-navigation/native"
import type { NativeStackNavigationProp } from "@react-navigation/native-stack"
import type { RootStackParamList } from "../types/navigation"
import { clearAllAuthData } from "../utils/auth"

const { width, height } = Dimensions.get("window")
const isTablet = width > 768
const isDesktop = width > 1024

type NavigationProp = NativeStackNavigationProp<RootStackParamList, "RoleSelect">

const FixedRoleSelectScreen = () => {
  const navigation = useNavigation<NavigationProp>()

  const handleRoleSelect = (role: "user" | "owner") => {
    console.log("Role selected:", role)
    if (role === "owner") {
      // For owners, navigate directly to registration form
      navigation.navigate("Login", { role, isRegistering: true })
    } else {
      // For users, navigate to login form
      navigation.navigate("Login", { role })
    }
  }

  const handleClearStorage = async () => {
    Alert.alert(
      "Clear Storage",
      "This will clear all stored authentication data. Are you sure?",
      [
        { text: "Cancel", style: "cancel" },
        { 
          text: "Clear", 
          style: "destructive",
          onPress: async () => {
            await clearAllAuthData()
            Alert.alert("Success", "All authentication data cleared!")
          }
        }
      ]
    )
  }

  const containerStyle = isDesktop
    ? styles.desktopContainer
    : isTablet
      ? styles.tabletContainer
      : styles.mobileContainer

  return (
    <ScrollView contentContainerStyle={[styles.scrollContainer, containerStyle]}>
      <StatusBar barStyle="dark-content" backgroundColor="#f8f9fa" />

      {/* Header */}
      <View style={styles.header}>
        <Text style={[styles.title, isDesktop && styles.desktopTitle]}>Choose Your Role</Text>
        <Text style={[styles.subtitle, isDesktop && styles.desktopSubtitle]}>How would you like to use TurfBook?</Text>
      </View>

      {/* Role Cards */}
      <View style={[styles.cardsContainer, isDesktop && styles.desktopCardsContainer]}>
        {/* User Card */}
        <TouchableOpacity
          style={[styles.roleCard, styles.userCard, isDesktop && styles.desktopRoleCard]}
          onPress={() => handleRoleSelect("user")}
          activeOpacity={0.8}
        >
          <View style={styles.cardHeader}>
            <View style={[styles.iconContainer, styles.userIconContainer]}>
              <Text style={styles.iconText}>👤</Text>
            </View>
            <Text style={[styles.cardTitle, isDesktop && styles.desktopCardTitle]}>Sports Enthusiast</Text>
          </View>

          <Text style={[styles.cardDescription, isDesktop && styles.desktopCardDescription]}>
            Book turfs, share your game moments, and connect with other players
          </Text>

          <View style={styles.featuresContainer}>
            <View style={styles.featureItem}>
              <Text style={styles.featureIcon}>🏟️</Text>
              <Text style={styles.featureText}>Book turf slots</Text>
            </View>
            <View style={styles.featureItem}>
              <Text style={styles.featureIcon}>📱</Text>
              <Text style={styles.featureText}>Share posts & reels</Text>
            </View>
            <View style={styles.featureItem}>
              <Text style={styles.featureIcon}>👥</Text>
              <Text style={styles.featureText}>Follow other players</Text>
            </View>
            <View style={styles.featureItem}>
              <Text style={styles.featureIcon}>🏆</Text>
              <Text style={styles.featureText}>Join communities</Text>
            </View>
          </View>

          <View style={[styles.selectButton, styles.userSelectButton]}>
            <Text style={styles.selectButtonText}>Select This Role</Text>
          </View>
        </TouchableOpacity>

        {/* Owner Card */}
        <TouchableOpacity
          style={[styles.roleCard, styles.ownerCard, isDesktop && styles.desktopRoleCard]}
          onPress={() => handleRoleSelect("owner")}
          activeOpacity={0.8}
        >
          <View style={styles.cardHeader}>
            <View style={[styles.iconContainer, styles.ownerIconContainer]}>
              <Text style={styles.iconText}>🏟️</Text>
            </View>
            <Text style={[styles.cardTitle, isDesktop && styles.desktopCardTitle]}>Turf Owner</Text>
          </View>

          <Text style={[styles.cardDescription, isDesktop && styles.desktopCardDescription]}>
            Manage your turf, showcase facilities, and grow your business
          </Text>

          <View style={styles.featuresContainer}>
            <View style={styles.featureItem}>
              <Text style={styles.featureIcon}>📅</Text>
              <Text style={styles.featureText}>Manage bookings</Text>
            </View>
            <View style={styles.featureItem}>
              <Text style={styles.featureIcon}>📸</Text>
              <Text style={styles.featureText}>Showcase facilities</Text>
            </View>
            <View style={styles.featureItem}>
              <Text style={styles.featureIcon}>📊</Text>
              <Text style={styles.featureText}>Business analytics</Text>
            </View>
            <View style={styles.featureItem}>
              <Text style={styles.featureIcon}>💬</Text>
              <Text style={styles.featureText}>Customer engagement</Text>
            </View>
          </View>

          <View style={[styles.selectButton, styles.ownerSelectButton]}>
            <Text style={styles.selectButtonText}>Select This Role</Text>
          </View>
        </TouchableOpacity>
      </View>

      {/* Footer */}
      <View style={styles.footer}>
        <Text style={[styles.footerText, isDesktop && styles.desktopFooterText]}>
          You can always change your role later in settings
        </Text>
      </View>

      {/* Debug: Clear Storage Button */}
      <View style={styles.debugContainer}>
        <TouchableOpacity 
          style={styles.clearStorageButton}
          onPress={handleClearStorage}
        >
          <Text style={styles.clearStorageText}>🧹 Clear Storage (Debug)</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  scrollContainer: {
    flexGrow: 1,
    backgroundColor: "#f8f9fa",
  },
  mobileContainer: {
    padding: 20,
  },
  tabletContainer: {
    padding: 40,
    alignItems: "center",
  },
  desktopContainer: {
    padding: 60,
    alignItems: "center",
    maxWidth: 1200,
    alignSelf: "center",
  },
  header: {
    alignItems: "center",
    marginBottom: 40,
  },
  title: {
    fontSize: 32,
    fontWeight: "bold",
    color: "#2c3e50",
    marginBottom: 12,
    textAlign: "center",
  },
  desktopTitle: {
    fontSize: 42,
  },
  subtitle: {
    fontSize: 16,
    color: "#7f8c8d",
    textAlign: "center",
    lineHeight: 24,
  },
  desktopSubtitle: {
    fontSize: 18,
  },
  cardsContainer: {
    gap: 20,
    marginBottom: 40,
  },
  desktopCardsContainer: {
    flexDirection: "row",
    width: "100%",
    maxWidth: 1000,
    justifyContent: "space-between",
  },
  roleCard: {
    backgroundColor: "#ffffff",
    borderRadius: 20,
    padding: 24,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 6,
    borderWidth: 2,
    borderColor: "transparent",
  },
  desktopRoleCard: {
    width: "48%",
    minHeight: 400,
  },
  userCard: {
    borderColor: "#3498db",
  },
  ownerCard: {
    borderColor: "#e74c3c",
  },
  cardHeader: {
    alignItems: "center",
    marginBottom: 20,
  },
  iconContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 16,
  },
  userIconContainer: {
    backgroundColor: "#3498db",
  },
  ownerIconContainer: {
    backgroundColor: "#e74c3c",
  },
  iconText: {
    fontSize: 36,
  },
  cardTitle: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#2c3e50",
    textAlign: "center",
  },
  desktopCardTitle: {
    fontSize: 28,
  },
  cardDescription: {
    fontSize: 16,
    color: "#7f8c8d",
    textAlign: "center",
    marginBottom: 24,
    lineHeight: 24,
  },
  desktopCardDescription: {
    fontSize: 18,
  },
  featuresContainer: {
    marginBottom: 24,
  },
  featureItem: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
  },
  featureIcon: {
    fontSize: 18,
    marginRight: 12,
    width: 24,
  },
  featureText: {
    fontSize: 14,
    color: "#34495e",
    flex: 1,
  },
  selectButton: {
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: "center",
    marginTop: "auto",
  },
  userSelectButton: {
    backgroundColor: "#3498db",
  },
  ownerSelectButton: {
    backgroundColor: "#e74c3c",
  },
  selectButtonText: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "bold",
  },
  footer: {
    alignItems: "center",
    paddingTop: 20,
  },
  footerText: {
    fontSize: 14,
    color: "#95a5a6",
    textAlign: "center",
  },
  desktopFooterText: {
    fontSize: 16,
  },
  debugContainer: {
    alignItems: "center",
    marginTop: 20,
    paddingTop: 20,
    borderTopWidth: 1,
    borderTopColor: "#e0e0e0",
  },
  clearStorageButton: {
    backgroundColor: "#ff6b6b",
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#ff5252",
  },
  clearStorageText: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "bold",
  },
})

export default FixedRoleSelectScreen
