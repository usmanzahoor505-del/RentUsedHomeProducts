import React from "react";
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Modal,
  TextInput,
  Alert,
  Platform,
  PermissionsAndroid,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigate } from "react-router";
import LinearGradient from "react-native-linear-gradient";
import {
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
  Camera,
  Edit3,
  X,
} from "lucide-react-native";
import { launchImageLibrary } from "react-native-image-picker";
import { useUser } from "../context/UserContext";
import { useDateFilter } from "../context/DateFilterContext";
import axios from "axios";
import { API_URL, IMAGE_BASE_URL, setAuthToken } from "../utils/api";

const PAKISTANI_CITIES = [
  "Rawalpindi",
  "Islamabad",
  "Lahore",
  "Karachi",
  "Faisalabad",
  "Multan",
  "Peshawar",
  "Quetta",
  "Sialkot",
];

export default function ProfileScreen() {
  const navigate = useNavigate();
  const {
    userId,
    isLoggedIn,
    logout,
    userRole,
    setUserName,
    setUserPhone,
    setUserCity,
    setUserCnic,
    setVehicleType,
    setVehiclePlate,
    profileImage,
    setProfileImage,
  } = useUser();
  const { clearDates } = useDateFilter();
  const [profile, setProfile] = React.useState(null);
  const [listingsCount, setListingsCount] = React.useState(0);
  const [isLoading, setIsLoading] = React.useState(true);
  const [uploadingAvatar, setUploadingAvatar] = React.useState(false);

  // Edit Profile Modal State
  const [showEditModal, setShowEditModal] = React.useState(false);
  const [editUsername, setEditUsername] = React.useState("");
  const [editPhone, setEditPhone] = React.useState("");
  const [editCity, setEditCity] = React.useState("Rawalpindi");
  const [editCnic, setEditCnic] = React.useState("");
  const [editVehicleType, setEditVehicleType] = React.useState("Motorcycle");
  const [editVehiclePlate, setEditVehiclePlate] = React.useState("");
  const [savingProfile, setSavingProfile] = React.useState(false);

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
      setProfileImage(profileRes.data?.profileImageUrl || null);
      setListingsCount(Array.isArray(productsRes.data) ? productsRes.data.length : 0);
    } catch (error) {
      console.error("Failed to fetch profile", error);
    } finally {
      setIsLoading(false);
    }
  };

  const openEditProfileModal = () => {
    if (!isLoggedIn || !userId) {
      Alert.alert("Login Required", "Please sign in to edit your profile.");
      return;
    }
    const source = profile || {};
    setEditUsername(source.username || "");
    setEditPhone(source.phoneNo || "");
    setEditCity(source.city || "Rawalpindi");
    setEditCnic(source.cnic || "");
    setEditVehicleType(source.vehicleType || "Motorcycle");
    setEditVehiclePlate(source.vehiclePlate || "");
    setShowEditModal(true);
  };

  const handleSaveProfile = async () => {
    if (!editUsername.trim()) {
      Alert.alert("Missing Field", "Name cannot be empty.");
      return;
    }
    if (!editPhone.trim()) {
      Alert.alert("Missing Field", "Phone number cannot be empty.");
      return;
    }

    setSavingProfile(true);
    try {
      const payload = {
        username: editUsername.trim(),
        phoneNo: editPhone.trim(),
        city: editCity.trim() || "Rawalpindi",
        cnic: editCnic.trim(),
      };
      if ((profile?.role || userRole) === "Courier") {
        payload.vehicleType = editVehicleType.trim();
        payload.vehiclePlate = editVehiclePlate.trim();
      }

      const res = await axios.put(`${API_URL}/users/profile/${userId}`, payload);
      const updated = res.data || {};

      setProfile((prev) => ({
        ...(prev || {}),
        username: updated.username || payload.username,
        phoneNo: updated.phoneNo || payload.phoneNo,
        city: updated.city || payload.city,
        cnic: updated.cnic ?? payload.cnic,
        vehicleType: updated.vehicleType ?? payload.vehicleType,
        vehiclePlate: updated.vehiclePlate ?? payload.vehiclePlate,
      }));
      setUserName(updated.username || payload.username);
      setUserPhone(updated.phoneNo || payload.phoneNo);
      setUserCity(updated.city || payload.city);
      setUserCnic(updated.cnic || payload.cnic || "");
      if (updated.vehicleType) setVehicleType(updated.vehicleType);
      if (updated.vehiclePlate !== undefined) setVehiclePlate(updated.vehiclePlate || "");

      setShowEditModal(false);
      Alert.alert("Success", "Your profile has been updated!");
    } catch (err) {
      const msg = err?.response?.data?.message || err?.message || "Failed to update profile.";
      Alert.alert("Error", String(msg));
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePickAvatar = async () => {
    if (!isLoggedIn || !userId) {
      Alert.alert("Login Required", "Please sign in to update your profile picture.");
      return;
    }

    if (Platform.OS === "android" && Platform.Version < 33) {
      try {
        const granted = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.READ_EXTERNAL_STORAGE
        );
        if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
          Alert.alert("Permission Denied", "Storage permission is required to pick a photo.");
          return;
        }
      } catch (_e) {}
    }

    launchImageLibrary(
      {
        mediaType: "photo",
        selectionLimit: 1,
        quality: 0.7,
        maxWidth: 600,
        maxHeight: 600,
        includeBase64: true,
      },
      async (response) => {
        if (response.didCancel || !response.assets?.length) return;
        if (response.errorCode) {
          Alert.alert("Error", response.errorMessage || "Could not open gallery.");
          return;
        }

        const asset = response.assets[0];
        setUploadingAvatar(true);
        try {
          let newAvatarUrl = null;
          if (asset.base64) {
            const mime = asset.type || "image/jpeg";
            const b64Res = await axios.post(`${API_URL}/users/upload-avatar-base64/${userId}`, {
              imageBase64: `data:${mime};base64,${asset.base64}`,
            });
            newAvatarUrl = b64Res.data?.profileImageUrl;
          }

          if (!newAvatarUrl && asset.uri) {
            const formData = new FormData();
            let uploadUri = asset.uri;
            if (Platform.OS === "android" && !uploadUri.startsWith("content://") && !uploadUri.startsWith("file://")) {
              uploadUri = `file://${uploadUri}`;
            }
            formData.append("avatar", {
              uri: uploadUri,
              name: asset.fileName || `avatar_${userId}.jpg`,
              type: asset.type || "image/jpeg",
            });
            const formRes = await fetch(`${API_URL}/users/upload-avatar/${userId}`, {
              method: "POST",
              body: formData,
              headers: { Accept: "application/json" },
            });
            if (formRes.ok) {
              const data = await formRes.json();
              newAvatarUrl = data?.profileImageUrl;
            }
          }

          if (newAvatarUrl) {
            setProfile((prev) => ({ ...(prev || {}), profileImageUrl: newAvatarUrl }));
            setProfileImage(newAvatarUrl);
            Alert.alert("Success", "Profile picture updated!");
          } else {
            Alert.alert("Error", "Could not upload profile picture.");
          }
        } catch (err) {
          const msg = err?.response?.data?.message || err?.message || "Avatar upload failed.";
          Alert.alert("Error", String(msg));
        } finally {
          setUploadingAvatar(false);
        }
      }
    );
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

  const rawAvatar = userData.profileImageUrl || profileImage;
  const avatarUri = rawAvatar
    ? rawAvatar.startsWith("/")
      ? `${IMAGE_BASE_URL}${rawAvatar}`
      : rawAvatar
    : "https://ui-avatars.com/api/?name=" + encodeURIComponent(userData.username || "User") + "&background=7C3AED&color=fff&size=200";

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
          <View style={styles.headerTopRow}>
            <Text style={styles.headerTitle}>Profile</Text>
            {isLoggedIn && (
              <TouchableOpacity
                style={styles.editProfileHeaderBtn}
                onPress={openEditProfileModal}
                activeOpacity={0.8}
              >
                <Edit3 size={14} color="#FFFFFF" />
                <Text style={styles.editProfileHeaderText}>Edit Profile</Text>
              </TouchableOpacity>
            )}
          </View>
          <View style={styles.profileInfo}>
            <TouchableOpacity
              style={styles.avatarContainer}
              onPress={handlePickAvatar}
              disabled={uploadingAvatar}
              activeOpacity={0.8}
            >
              <Image
                source={{ uri: avatarUri }}
                style={styles.avatar}
              />
              <View style={styles.editAvatarBtn}>
                {uploadingAvatar ? (
                  <ActivityIndicator size="small" color="#9333EA" />
                ) : (
                  <Camera size={15} color="#9333EA" />
                )}
              </View>
            </TouchableOpacity>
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
          <View style={styles.sectionHeaderRow}>
            <Text style={[styles.sectionTitle, { marginBottom: 0 }]}>Contact Information</Text>
            {isLoggedIn && (
              <TouchableOpacity onPress={openEditProfileModal}>
                <Text style={styles.editInlineLink}>Edit</Text>
              </TouchableOpacity>
            )}
          </View>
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

      {/* Edit Profile Modal */}
      <Modal
        visible={showEditModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowEditModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Update Profile</Text>
              <TouchableOpacity onPress={() => setShowEditModal(false)} style={styles.modalCloseBtn}>
                <X size={20} color="#6B7280" />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <Text style={styles.fieldLabel}>Full Name *</Text>
              <TextInput
                style={styles.modalInput}
                value={editUsername}
                onChangeText={setEditUsername}
                placeholder="Your full name"
                placeholderTextColor="#9CA3AF"
              />

              <Text style={styles.fieldLabel}>Phone Number *</Text>
              <TextInput
                style={styles.modalInput}
                value={editPhone}
                onChangeText={setEditPhone}
                placeholder="03XX-XXXXXXX"
                keyboardType="phone-pad"
                placeholderTextColor="#9CA3AF"
              />

              <Text style={styles.fieldLabel}>City *</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
                {PAKISTANI_CITIES.map((c) => {
                  const active = editCity.toLowerCase() === c.toLowerCase();
                  return (
                    <TouchableOpacity
                      key={c}
                      onPress={() => setEditCity(c)}
                      style={[styles.cityChip, active && styles.cityChipActive]}
                    >
                      <Text style={[styles.cityChipText, active && styles.cityChipTextActive]}>{c}</Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
              <TextInput
                style={styles.modalInput}
                value={editCity}
                onChangeText={setEditCity}
                placeholder="City"
                placeholderTextColor="#9CA3AF"
              />

              <Text style={styles.fieldLabel}>CNIC (Optional)</Text>
              <TextInput
                style={styles.modalInput}
                value={editCnic}
                onChangeText={setEditCnic}
                placeholder="XXXXX-XXXXXXX-X"
                placeholderTextColor="#9CA3AF"
              />

              {(profile?.role || userRole) === "Courier" && (
                <>
                  <Text style={styles.fieldLabel}>Vehicle Type</Text>
                  <TextInput
                    style={styles.modalInput}
                    value={editVehicleType}
                    onChangeText={setEditVehicleType}
                    placeholder="Motorcycle / Car / Van"
                    placeholderTextColor="#9CA3AF"
                  />
                  <Text style={styles.fieldLabel}>Vehicle Plate</Text>
                  <TextInput
                    style={styles.modalInput}
                    value={editVehiclePlate}
                    onChangeText={setEditVehiclePlate}
                    placeholder="e.g. RWP-1234"
                    autoCapitalize="characters"
                    placeholderTextColor="#9CA3AF"
                  />
                </>
              )}

              <View style={styles.modalActions}>
                <TouchableOpacity
                  style={styles.cancelModalBtn}
                  onPress={() => setShowEditModal(false)}
                  disabled={savingProfile}
                >
                  <Text style={styles.cancelModalText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.saveModalBtn, savingProfile && { opacity: 0.7 }]}
                  onPress={handleSaveProfile}
                  disabled={savingProfile}
                >
                  {savingProfile ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.saveModalText}>Save Changes</Text>
                  )}
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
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
  },
  headerTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 24,
  },
  editProfileHeaderBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.2)",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    gap: 6,
  },
  editProfileHeaderText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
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
  sectionHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  editInlineLink: {
    fontSize: 13,
    fontWeight: "700",
    color: "#9333EA",
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(17, 24, 39, 0.55)",
    justifyContent: "flex-end",
  },
  modalCard: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    maxHeight: "88%",
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#111827",
  },
  modalCloseBtn: {
    padding: 4,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: "#374151",
    marginBottom: 6,
  },
  modalInput: {
    backgroundColor: "#F9FAFB",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    color: "#111827",
    marginBottom: 14,
  },
  cityChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    backgroundColor: "#F3F4F6",
    marginRight: 8,
  },
  cityChipActive: {
    backgroundColor: "#9333EA",
  },
  cityChipText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#374151",
  },
  cityChipTextActive: {
    color: "#FFFFFF",
  },
  modalActions: {
    flexDirection: "row",
    gap: 12,
    marginTop: 8,
    marginBottom: 16,
  },
  cancelModalBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 14,
    backgroundColor: "#F3F4F6",
    alignItems: "center",
  },
  cancelModalText: {
    color: "#374151",
    fontWeight: "700",
    fontSize: 14,
  },
  saveModalBtn: {
    flex: 2,
    paddingVertical: 13,
    borderRadius: 14,
    backgroundColor: "#9333EA",
    alignItems: "center",
  },
  saveModalText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 14,
  },
});
