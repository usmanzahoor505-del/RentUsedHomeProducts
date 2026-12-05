import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Alert,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigate } from "react-router";
import LinearGradient from "react-native-linear-gradient";
import {
  ArrowLeft,
  MapPin,
  Truck,
  Bike,
  Navigation,
  CheckCircle2,
  ArrowRight,
  ShieldCheck,
  Car,
  RefreshCw,
} from "lucide-react-native";
import { useUser } from "../context/UserContext";
import api from "../utils/api";
import {
  fetchUserCurrentLocation,
  getCityCoords,
} from "../utils/locationUtils";
import LocationMapPicker from "../Components/LocationMapPicker";

const VEHICLE_OPTIONS = [
  { id: "Motorcycle", title: "Motorcycle", icon: Bike },
  { id: "Car", title: "Car / Sedan", icon: Car },
  { id: "Rickshaw", title: "Rickshaw", icon: Truck },
  { id: "Van", title: "Pickup Van", icon: Truck },
];

export default function CourierInfoScreen() {
  const navigate = useNavigate();
  const {
    userId,
    userName,
    userPhone,
    userCnic,
    userCity,
    vehicleType,
    setVehicleType,
    vehiclePlate,
    setVehiclePlate,
    courierLat,
    setCourierLat,
    courierLng,
    setCourierLng,
    setUserRole,
    setIsOnline,
  } = useUser();

  const activeCity = userCity || "Rawalpindi";
  const cityDefault = getCityCoords(activeCity);

  // Vehicle Form State
  const [selectedVehicle, setSelectedVehicle] = useState(vehicleType || "Motorcycle");
  const [plateNumber, setPlateNumber] = useState(vehiclePlate || "");

  // Live GPS State
  const [currentLat, setCurrentLat] = useState(courierLat || cityDefault.latitude);
  const [currentLng, setCurrentLng] = useState(courierLng || cityDefault.longitude);
  const [gpsAddress, setGpsAddress] = useState(`${activeCity}, Pakistan`);
  const [isGpsAcquired, setIsGpsAcquired] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [showMapPicker, setShowMapPicker] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    acquireCurrentGps();
  }, []);

  const acquireCurrentGps = async () => {
    setIsLocating(true);
    try {
      const loc = await fetchUserCurrentLocation(activeCity);
      if (loc && loc.latitude && loc.longitude) {
        setCurrentLat(loc.latitude);
        setCurrentLng(loc.longitude);
        setGpsAddress(loc.address || `${loc.city || activeCity}, Pakistan`);
        setIsGpsAcquired(true);
      }
    } catch (err) {
      console.warn("GPS acquire error:", err);
      const fallback = getCityCoords(activeCity);
      setCurrentLat(fallback.latitude);
      setCurrentLng(fallback.longitude);
      setGpsAddress(`${fallback.name}, Pakistan`);
      setIsGpsAcquired(true);
    } finally {
      setIsLocating(false);
    }
  };

  const handleSaveCourierInfo = async () => {
    if (!plateNumber.trim()) {
      Alert.alert("Vehicle Plate Required", "Please enter your vehicle registration plate number (e.g. RWP-7788).");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        username: (userName || "Courier").trim(),
        phoneNo: (userPhone || "0300-0000000").trim(),
        city: activeCity,
        cnic: userCnic ? userCnic.trim() : null,
        vehicleType: selectedVehicle,
        vehiclePlate: plateNumber.trim().toUpperCase(),
        latitude: currentLat,
        longitude: currentLng,
      };

      if (userId) {
        await api.put(`/users/${userId}/courier-info`, payload);
      }

      setVehicleType(selectedVehicle);
      setVehiclePlate(plateNumber.trim().toUpperCase());
      setCourierLat(currentLat);
      setCourierLng(currentLng);
      setUserRole("Courier");
      setIsOnline(true);

      navigate("/courier-home");
    } catch (error) {
      console.error("Failed to save courier info:", error);
      const msg = error.response?.data?.message || "Could not save courier details. Please try again.";
      Alert.alert("Save Failed", msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Compact Header */}
        <LinearGradient
          colors={["#9333EA", "#7C3AED", "#6D28D9"]}
          style={styles.headerBanner}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
        >
          <View style={styles.bannerTopRow}>
            <TouchableOpacity
              style={styles.backBtn}
              onPress={() => navigate("/courier-home")}
              activeOpacity={0.8}
            >
              <ArrowLeft size={20} color="#FFFFFF" />
            </TouchableOpacity>
            <View style={styles.statusPill}>
              <ShieldCheck size={14} color="#10B981" />
              <Text style={styles.statusPillText}>Delivery Rider Setup</Text>
            </View>
          </View>
          <Text style={styles.bannerTitle} numberOfLines={1}>{userName || "Delivery Partner"}</Text>
          <Text style={styles.bannerSubtext} numberOfLines={1}>
            {activeCity}{userPhone ? ` • ${userPhone}` : ""}
          </Text>
        </LinearGradient>

        {/* Vehicle Setup */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Truck size={18} color="#9333EA" />
            <Text style={styles.cardTitle}>Vehicle Details</Text>
          </View>

          <View style={styles.vehicleGrid}>
            {VEHICLE_OPTIONS.map((v) => {
              const isSelected = selectedVehicle === v.id;
              const IconComp = v.icon;
              return (
                <TouchableOpacity
                  key={v.id}
                  style={[styles.vehicleOptionCard, isSelected && styles.vehicleOptionActive]}
                  onPress={() => setSelectedVehicle(v.id)}
                  activeOpacity={0.8}
                >
                  <View style={[styles.vehicleIconCircle, isSelected && styles.vehicleIconCircleActive]}>
                    <IconComp size={20} color={isSelected ? "#FFFFFF" : "#9333EA"} />
                  </View>
                  <Text style={[styles.vehicleTitle, isSelected && styles.vehicleTitleActive]}>
                    {v.title}
                  </Text>
                  {isSelected && (
                    <View style={styles.vehicleSelectedBadge}>
                      <CheckCircle2 size={14} color="#9333EA" />
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>Vehicle Plate Number</Text>
            <View style={styles.inputWrapper}>
              <Truck size={18} color="#9CA3AF" style={styles.inputIcon} />
              <TextInput
                style={[styles.input, { fontWeight: "700", letterSpacing: 1 }]}
                value={plateNumber}
                onChangeText={(val) => setPlateNumber(val.toUpperCase())}
                placeholder="e.g. RWP-7788"
                placeholderTextColor="#9CA3AF"
                autoCapitalize="characters"
              />
            </View>
          </View>
        </View>

        {/* Live Device GPS Location (Minimal & Working!) */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Navigation size={18} color="#9333EA" />
            <Text style={styles.cardTitle}>Live GPS Location</Text>
          </View>

          <View style={styles.gpsStatusCard}>
            <View style={styles.gpsCoordsRow}>
              <View style={[styles.gpsDot, isGpsAcquired ? styles.gpsDotActive : styles.gpsDotPending]} />
              <View style={{ flex: 1 }}>
                <Text style={styles.gpsCoordsTitle}>
                  {isLocating
                    ? "Acquiring GPS..."
                    : isGpsAcquired
                      ? gpsAddress
                      : `${activeCity}, Pakistan`}
                </Text>
                <Text style={styles.gpsCoordsSubtitle}>
                  {Number(currentLat).toFixed(4)}, {Number(currentLng).toFixed(4)}
                </Text>
              </View>
            </View>

            <View style={styles.gpsBtnRow}>
              <TouchableOpacity
                style={[styles.calibrateBtn, isLocating && styles.calibrateBtnDisabled]}
                onPress={acquireCurrentGps}
                disabled={isLocating}
                activeOpacity={0.8}
              >
                {isLocating ? (
                  <ActivityIndicator size="small" color="#9333EA" />
                ) : (
                  <RefreshCw size={15} color="#9333EA" />
                )}
                <Text style={styles.calibrateBtnText}>
                  {isLocating ? "Locating..." : "Current GPS"}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.mapBtn}
                onPress={() => setShowMapPicker(true)}
                activeOpacity={0.8}
              >
                <MapPin size={15} color="#FFFFFF" />
                <Text style={styles.mapBtnText}>Pin on Map</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* Submit Button */}
        <TouchableOpacity
          style={[styles.submitButton, saving && styles.submitButtonDisabled]}
          onPress={handleSaveCourierInfo}
          disabled={saving}
          activeOpacity={0.85}
        >
          {saving ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <>
              <Text style={styles.submitButtonText}>Save & Launch Courier Radar</Text>
              <ArrowRight size={20} color="#FFFFFF" style={{ marginLeft: 8 }} />
            </>
          )}
        </TouchableOpacity>
      </ScrollView>

      {/* Interactive Map Picker for Exact Rider Location */}
      <LocationMapPicker
        visible={showMapPicker}
        onClose={() => setShowMapPicker(false)}
        initialLocation={{
          latitude: currentLat,
          longitude: currentLng,
          address: gpsAddress,
          city: activeCity,
        }}
        onSelectLocation={(loc) => {
          setCurrentLat(loc.latitude);
          setCurrentLng(loc.longitude);
          setGpsAddress(loc.address || `${activeCity}, Pakistan`);
          setIsGpsAcquired(true);
        }}
        mode="select"
        autoLocate={false}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F9FAFB" },
  scrollContent: { paddingBottom: 36 },
  headerBanner: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 22,
    borderBottomLeftRadius: 26,
    borderBottomRightRadius: 26,
  },
  bannerTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 10,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.2)",
    justifyContent: "center",
    alignItems: "center",
  },
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    backgroundColor: "rgba(255, 255, 255, 0.2)",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 16,
    gap: 6,
  },
  statusPillText: { color: "#FFFFFF", fontSize: 11, fontWeight: "700" },
  bannerTitle: { fontSize: 22, fontWeight: "800", color: "#FFFFFF" },
  bannerSubtext: { fontSize: 13, color: "#E9D5FF", marginTop: 2 },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 16,
    marginHorizontal: 16,
    marginTop: 14,
    borderWidth: 1,
    borderColor: "#F3F4F6",
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 12,
  },
  cardTitle: { fontSize: 15, fontWeight: "800", color: "#111827" },
  vehicleGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 10,
  },
  vehicleOptionCard: {
    width: "48%",
    backgroundColor: "#F9FAFB",
    borderWidth: 1.5,
    borderColor: "#E5E7EB",
    borderRadius: 14,
    padding: 12,
    alignItems: "center",
    position: "relative",
  },
  vehicleOptionActive: {
    backgroundColor: "#FAF5FF",
    borderColor: "#9333EA",
  },
  vehicleIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#F3E8FF",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 6,
  },
  vehicleIconCircleActive: { backgroundColor: "#9333EA" },
  vehicleTitle: { fontSize: 13, fontWeight: "700", color: "#374151", textAlign: "center" },
  vehicleTitleActive: { color: "#6D28D9" },
  vehicleSelectedBadge: { position: "absolute", top: 8, right: 8 },
  inputGroup: { marginTop: 14 },
  inputLabel: { fontSize: 12, fontWeight: "700", color: "#374151", marginBottom: 6 },
  inputWrapper: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F9FAFB",
    borderWidth: 1.5,
    borderColor: "#E5E7EB",
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  inputIcon: { marginRight: 8 },
  input: { flex: 1, height: 44, fontSize: 14, color: "#111827" },
  gpsStatusCard: {
    backgroundColor: "#F9FAFB",
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  gpsCoordsRow: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 12 },
  gpsDot: { width: 12, height: 12, borderRadius: 6 },
  gpsDotActive: { backgroundColor: "#10B981" },
  gpsDotPending: { backgroundColor: "#F59E0B" },
  gpsCoordsTitle: { fontSize: 13, fontWeight: "700", color: "#111827" },
  gpsCoordsSubtitle: { fontSize: 11, color: "#6B7280", marginTop: 2 },
  gpsBtnRow: { flexDirection: "row", gap: 8 },
  calibrateBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: "#F3E8FF",
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#DDD6FE",
  },
  calibrateBtnDisabled: { opacity: 0.6 },
  calibrateBtnText: { fontSize: 12, fontWeight: "700", color: "#7C3AED", flexShrink: 1 },
  mapBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: "#9333EA",
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 10,
  },
  mapBtnText: { fontSize: 12, fontWeight: "700", color: "#FFFFFF", flexShrink: 1 },
  submitButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#9333EA",
    marginHorizontal: 16,
    marginTop: 20,
    paddingVertical: 15,
    paddingHorizontal: 16,
    borderRadius: 14,
    elevation: 4,
  },
  submitButtonDisabled: { opacity: 0.6 },
  submitButtonText: { color: "#FFFFFF", fontSize: 15, fontWeight: "800", flexShrink: 1 },
});
