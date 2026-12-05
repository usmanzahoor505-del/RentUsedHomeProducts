import React from "react";
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigate } from "react-router";
import LinearGradient from "react-native-linear-gradient";
import {
  User,
  Package,
  Star,
  Settings,
  LogOut,
  ChevronRight,
  MapPin,
  Mail,
  Phone,
  Calendar,
  Shield,
  Heart,
  Bell,
  Repeat,
} from "lucide-react-native";
import { useUser } from "../context/UserContext";
import { useDateFilter } from "../context/DateFilterContext";
import axios from "axios";
import { API_URL, setAuthToken } from "../utils/api";

export default function ProfileScreen() {
  const navigate = useNavigate();
  const { userId, isLoggedIn, logout } = useUser();
  const { clearDates } = useDateFilter();
  const [profile, setProfile] = React.useState(null);
  const [listingsCount, setListingsCount] = React.useState(0);
  const [isLoading, setIsLoading] = React.useState(true);

  React.useEffect(() => {
    if (isLoggedIn && userId) {
      fetchProfile();
    } else {
      setIsLoading(false);
    }
  }, [userId, isLoggedIn]);

  const fetchProfile = async () => {
    try {
      setIsLoading(true);
      const [profileRes, productsRes] = await Promise.all([
        axios.get(`${API_URL}/users/profile/${userId}`),
        axios.get(`${API_URL}/products/byuser/${userId}`).catch(() => ({ data: [] })),
      ]);
      setProfile(profileRes.data);
      setListingsCount(Array.isArray(productsRes.data) ? productsRes.data.length : 0);
    } catch (error) {
      console.error("Failed to fetch profile", error);
    } finally {
      setIsLoading(false);
    }
  };

  const userStats = [
    { label: "Listings", value: String(profile?.listingsCount ?? listingsCount ?? 0), icon: Package, color: "#9333EA" },
    { label: "As Owner", value: Number(profile?.avgOwnerRating || 0).toFixed(1), icon: Star, color: "#EAB308" },
    { label: "As Renter", value: Number(profile?.avgRenterRating || 0).toFixed(1), icon: Star, color: "#EAB308" },
    { label: "Reviews", value: String((profile?.reviewsAsOwner?.length || 0) + (profile?.reviewsAsRenter?.length || 0)), icon: Shield, color: "#16A34A" },
  ];

  const menuItems = [
    { icon: Package, label: "My Listings", path: "/my-adds", color: "#9333EA" },
    { icon: Calendar, label: "My Rentals", path: "/my-rentals", color: "#2563EB" },
    { icon: Repeat, label: "Recurring Schedules", path: "/recurring-bookings", color: "#7C3AED" },
    { icon: Heart, label: "My Wishlist", path: "/wishlist", color: "#DC2626" },
    { icon: Bell, label: "Notifications", path: "/notifications", color: "#7C3AED" },
    ...(userId ? [{ icon: Star, label: "My Reviews", path: "/vendor/" + userId, color: "#CA8A04" }] : []),
    { icon: Settings, label: "Settings", path: "/settings", color: "#4B5563" },
  ];

  const handleLogout = () => {
    setAuthToken(null);
    clearDates();
    logout();
    navigate("/login", { replace: true });
  };

  if (isLoading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color="#9333EA" />
      </View>
    );
  }

  const userData = profile || {
    username: "Guest User",
    email: "N/A",
    phoneNo: "N/A",
    city: "N/A"
  };

  return (
    <SafeAreaView style={styles.safeRoot} edges={["top"]}>
      <ScrollView 
        style={styles.container} 
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Header with Gradient */}
        <LinearGradient
          colors={["#9333EA", "#7C3AED"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.header}
        >
          <Text style={styles.headerTitle}>Profile</Text>
          <View style={styles.profileInfo}>
            <View style={styles.avatarContainer}>
              <Image
                source={{ uri: "https://ui-avatars.com/api/?name=" + encodeURIComponent(userData.username || "User") + "&background=7C3AED&color=fff&size=200" }}
                style={styles.avatar}
              />
              <View style={styles.editAvatarBtn}>
                <User size={14} color="#9333EA" />
              </View>
            </View>
            <View style={styles.nameContainer}>
              <Text style={styles.userName} numberOfLines={1}>{userData.username}</Text>
              <View style={styles.locationRow}>
                <MapPin size={14} color="#E9D5FF" />
                <Text style={styles.userLocation} numberOfLines={1}>{userData.city || "Pakistan"}</Text>
              </View>
              {isLoggedIn && (
                <View style={styles.verifiedBadge}>
                  <Text style={styles.verifiedText}>Verified Member</Text>
                </View>
              )}
            </View>
          </View>
        </LinearGradient>

        {/* Stats Cards */}
        <View style={styles.statsCard}>
          <View style={styles.statsGrid}>
            {userStats.map((stat, index) => (
              <View key={index} style={styles.statItem}>
                <stat.icon size={20} color={stat.color} />
                <Text style={styles.statValue}>{stat.value}</Text>
                <Text style={styles.statLabel} numberOfLines={1}>{stat.label}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Contact Info */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Contact Information</Text>
          <View style={styles.infoList}>
            <View style={styles.infoItem}>
              <Mail size={20} color="#9CA3AF" style={styles.infoIcon} />
              <View style={{ flex: 1 }}>
                <Text style={styles.infoLabel}>Email</Text>
                <Text style={styles.infoValue} numberOfLines={1}>{userData.email}</Text>
              </View>
            </View>
            <View style={styles.infoItem}>
              <Phone size={20} color="#9CA3AF" style={styles.infoIcon} />
              <View style={{ flex: 1 }}>
                <Text style={styles.infoLabel}>Phone</Text>
                <Text style={styles.infoValue} numberOfLines={1}>{userData.phoneNo || "Not provided"}</Text>
              </View>
            </View>
            <View style={styles.infoItem}>
              <Calendar size={20} color="#9CA3AF" style={styles.infoIcon} />
              <View style={{ flex: 1 }}>
                <Text style={styles.infoLabel}>Account Status</Text>
                <Text style={styles.infoValue}>{isLoggedIn ? "Active Member" : "Guest"}</Text>
              </View>
            </View>
          </View>
        </View>

        {/* Menu List */}
        <View style={styles.menuCard}>
          {menuItems.map((item, index) => (
            <TouchableOpacity
              key={index}
              style={[styles.menuItem, index === menuItems.length - 1 && styles.noBorder]}
              onPress={() => navigate(item.path)}
            >
              <View style={styles.menuLeft}>
                <View style={styles.menuIconBox}>
                  <item.icon size={20} color={item.color} />
                </View>
                <Text style={styles.menuLabel}>{item.label}</Text>
              </View>
              <ChevronRight size={20} color="#9CA3AF" />
            </TouchableOpacity>
          ))}
        </View>

        {/* Logout Button */}
        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
          <LogOut size={20} color="#DC2626" style={styles.logoutIcon} />
          <Text style={styles.logoutText}>{isLoggedIn ? "Logout" : "Sign In"}</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeRoot: {
    flex: 1,
    backgroundColor: "#9333EA",
  },
  container: {
    flex: 1,
    backgroundColor: "#F9FAFB",
  },
  scrollContent: {
    paddingBottom: 24,
  },
  header: {
    paddingHorizontal: 24,
    paddingTop: 14,
    paddingBottom: 64,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#FFFFFF",
    marginBottom: 24,
  },
  profileInfo: {
    flexDirection: "row",
    alignItems: "center",
  },
  avatarContainer: {
    position: "relative",
  },
  avatar: {
    width: 90,
    height: 90,
    borderRadius: 45,
    borderWidth: 4,
    borderColor: "#FFFFFF",
  },
  editAvatarBtn: {
    position: "absolute",
    bottom: 0,
    right: 0,
    width: 32,
    height: 32,
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    justifyContent: "center",
    alignItems: "center",
    elevation: 4,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
  },
  nameContainer: {
    marginLeft: 16,
    flex: 1,
  },
  userName: {
    fontSize: 22,
    fontWeight: "bold",
    color: "#FFFFFF",
    marginBottom: 4,
  },
  locationRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
  },
  userLocation: {
    fontSize: 14,
    color: "#E9D5FF",
    marginLeft: 4,
  },
  verifiedBadge: {
    backgroundColor: "rgba(255, 255, 255, 0.2)",
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 20,
    alignSelf: "flex-start",
  },
  verifiedText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "600",
  },
  statsCard: {
    marginHorizontal: 24,
    marginTop: -40,
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    padding: 24,
    elevation: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    marginBottom: 24,
  },
  statsGrid: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  statItem: {
    alignItems: "center",
    flex: 1,
  },
  statValue: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#111827",
    marginVertical: 4,
  },
  statLabel: {
    fontSize: 10,
    color: "#6B7280",
    textAlign: "center",
  },
  section: {
    marginHorizontal: 24,
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    padding: 20,
    marginBottom: 24,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 5,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: "bold",
    color: "#111827",
    marginBottom: 16,
  },
  infoList: {
    gap: 16,
  },
  infoItem: {
    flexDirection: "row",
    alignItems: "center",
  },
  infoIcon: {
    marginRight: 12,
  },
  infoLabel: {
    fontSize: 10,
    color: "#6B7280",
  },
  infoValue: {
    fontSize: 14,
    fontWeight: "500",
    color: "#111827",
  },
  menuCard: {
    marginHorizontal: 24,
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    overflow: "hidden",
    marginBottom: 24,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 5,
  },
  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#F3F4F6",
  },
  noBorder: {
    borderBottomWidth: 0,
  },
  menuLeft: {
    flexDirection: "row",
    alignItems: "center",
  },
  menuIconBox: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#F3F4F6",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  menuLabel: {
    fontSize: 15,
    fontWeight: "500",
    color: "#111827",
  },
  logoutBtn: {
    marginHorizontal: 24,
    flexDirection: "row",
    backgroundColor: "#FEF2F2",
    height: 56,
    borderRadius: 20,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 16,
  },
  logoutIcon: {
    marginRight: 8,
  },
  logoutText: {
    color: "#DC2626",
    fontSize: 16,
    fontWeight: "bold",
  },
});
