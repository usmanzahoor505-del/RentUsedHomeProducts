import React, { useState, useEffect, useRef } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Dimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigate, useParams } from "react-router";
import {
  ArrowLeft,
  MapPin,
  Phone,
  Truck,
  CheckCircle2,
  Clock,
  ShieldCheck,
  Package,
  Send,
  Check,
} from "lucide-react-native";
import { WebView } from "react-native-webview";
import { useUser } from "../context/UserContext";
import api, { IMAGE_BASE_URL } from "../utils/api";
import { PAKISTANI_CITIES_COORDS, fetchUserCurrentLocation, getCityCoords } from "../utils/locationUtils";

const { width } = Dimensions.get("window");

export default function DeliveryTrackingScreen() {
  const navigate = useNavigate();
  const { id } = useParams(); // rentalId
  const { userId } = useUser();

  const [deliveryData, setDeliveryData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState(null);
  const [nearbyCouriers, setNearbyCouriers] = useState([]);
  const [sendingCourierId, setSendingCourierId] = useState(null);

  const webViewRef = useRef(null);

  useEffect(() => {
    fetchTrackingData();
    const interval = setInterval(() => {
      fetchTrackingData(false);
    }, 8000);
    return () => clearInterval(interval);
  }, [id]);

  const resolveCityFromDelivery = (data) => {
    if (data?.owner?.city && data.owner.city.trim()) return data.owner.city.trim();
    const addr = (data?.pickupAddress || "").toLowerCase();
    for (const [key, val] of Object.entries(PAKISTANI_CITIES_COORDS)) {
      if (addr.includes(key)) return val.name;
    }
    return "Rawalpindi";
  };

  useEffect(() => {
    if (deliveryData && deliveryData.status === "Pending") {
      loadNearbyCouriers(deliveryData);
    }
  }, [deliveryData?.deliveryId, deliveryData?.status]);

  const loadNearbyCouriers = async (data) => {
    try {
      const targetCity = resolveCityFromDelivery(data);
      const fallback = getCityCoords(targetCity);
      const pLat = data?.pickupLatitude || fallback.latitude;
      const pLng = data?.pickupLongitude || fallback.longitude;
      const loc = await fetchUserCurrentLocation(targetCity);
      const uLat = loc?.latitude || pLat;
      const uLng = loc?.longitude || pLng;
      const res = await api.get(
        `/deliveries/couriers/nearby?lat=${pLat}&lng=${pLng}&userLat=${uLat}&userLng=${uLng}&city=${encodeURIComponent(targetCity)}`
      );
      setNearbyCouriers((res.data || []).filter((c) => c.userId !== userId));
    } catch (e) {}
  };

  const handleSendSingleCourier = async (courier) => {
    if (!deliveryData?.deliveryId) return;
    try {
      setSendingCourierId(courier.userId);
      const res = await api.post(`/deliveries/${deliveryData.deliveryId}/send-requests`, {
        courierIds: [courier.userId],
      });
      Alert.alert("Request Sent!", res.data?.message || `Delivery request sent to ${courier.username}!`);
      fetchTrackingData(false);
    } catch (err) {
      Alert.alert("Notice", err.response?.data?.message || "Could not send request.");
    } finally {
      setSendingCourierId(null);
    }
  };

  const fetchTrackingData = async (showLoading = true) => {
    if (showLoading) setIsLoading(true);
    try {
      const res = await api.get(`/deliveries/by-rental/${id}`);
      setDeliveryData(res.data);
      setErrorMsg(null);
    } catch (error) {
      console.error("Failed to load tracking data:", error);
      if (showLoading) {
        setErrorMsg("No active delivery found for this rental.");
      }
    } finally {
      if (showLoading) setIsLoading(false);
    }
  };

  const handleCall = (phoneNumber) => {
    if (!phoneNumber) {
      Alert.alert("No Phone", "Phone number is not available.");
      return;
    }
    Linking.openURL(`tel:${phoneNumber}`).catch(() => {
      Alert.alert("Error", "Cannot make phone calls on this device.");
    });
  };

  if (isLoading) {
    return (
      <SafeAreaView style={styles.centerContainer}>
        <ActivityIndicator size="large" color="#9333EA" />
        <Text style={{ marginTop: 12, color: "#6B7280" }}>Locating courier & shipment...</Text>
      </SafeAreaView>
    );
  }

  if (errorMsg || !deliveryData) {
    return (
      <SafeAreaView style={styles.centerContainer}>
        <Package size={48} color="#D1D5DB" />
        <Text style={{ marginTop: 12, fontSize: 16, fontWeight: "700", color: "#374151" }}>
          {errorMsg || "Delivery Not Found"}
        </Text>
        <TouchableOpacity style={styles.backHomeBtn} onPress={() => navigate(-1)}>
          <Text style={styles.backHomeText}>Go Back</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  const isOwner = userId === deliveryData.owner?.userId;
  const isRenter = userId === deliveryData.renter?.userId;

  const isAssigned = deliveryData.status !== "Pending";
  const isPickedUp = deliveryData.status === "InTransit" || deliveryData.status === "Delivered";
  const isDelivered = deliveryData.status === "Delivered";

  // Coordinates
  const pickupLat = deliveryData.pickupLatitude || 33.5973;
  const pickupLng = deliveryData.pickupLongitude || 73.0479;
  const dropLat = deliveryData.dropoffLatitude || 33.6000;
  const dropLng = deliveryData.dropoffLongitude || 73.0550;
  const courierLat = deliveryData.courierLatitude || pickupLat;
  const courierLng = deliveryData.courierLongitude || pickupLng;

  // Condition photos parse
  let conditionPhotos = [];
  try {
    if (deliveryData.conditionPhotos) {
      conditionPhotos = JSON.parse(deliveryData.conditionPhotos);
    }
  } catch (e) {
    // fallback
  }

  const mapHtml = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
        <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
        <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
        <style>
          body { margin: 0; padding: 0; }
          #map { width: 100vw; height: 100vh; }
        </style>
      </head>
      <body>
        <div id="map"></div>
        <script>
          var map = L.map('map', { zoomControl: false }).setView([${courierLat}, ${courierLng}], 13);
          L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '© OpenStreetMap'
          }).addTo(map);

          // Owner Pickup Pin
          var pickupIcon = L.divIcon({
            html: '<div style="background-color: #9333EA; color: white; width: 30px; height: 30px; border-radius: 15px; display: flex; align-items: center; justify-content: center; font-size: 14px; border: 2px solid white;">📦</div>',
            iconSize: [30, 30],
            iconAnchor: [15, 15]
          });
          L.marker([${pickupLat}, ${pickupLng}], { icon: pickupIcon }).addTo(map).bindPopup("Pickup (Owner)");

          // Renter Dropoff Pin
          var dropIcon = L.divIcon({
            html: '<div style="background-color: #F97316; color: white; width: 30px; height: 30px; border-radius: 15px; display: flex; align-items: center; justify-content: center; font-size: 14px; border: 2px solid white;">📍</div>',
            iconSize: [30, 30],
            iconAnchor: [15, 15]
          });
          L.marker([${dropLat}, ${dropLng}], { icon: dropIcon }).addTo(map).bindPopup("Destination (Renter)");

          ${
            isAssigned
              ? `
          // Courier Moving Pin
          var courierIcon = L.divIcon({
            html: '<div style="background-color: #10B981; color: white; width: 36px; height: 36px; border-radius: 18px; display: flex; align-items: center; justify-content: center; font-size: 18px; border: 3px solid white; box-shadow: 0 3px 8px rgba(0,0,0,0.4);">🛵</div>',
            iconSize: [36, 36],
            iconAnchor: [18, 18]
          });
          L.marker([${courierLat}, ${courierLng}], { icon: courierIcon }).addTo(map).bindPopup("<b>${(deliveryData.courier?.username || 'Courier Rider').replace(/"/g, '&quot;')}</b><br>Live GPS Active");
          `
              : ""
          }

          var group = new L.featureGroup([
            L.marker([${pickupLat}, ${pickupLng}]),
            L.marker([${dropLat}, ${dropLng}])
          ]);
          map.fitBounds(group.getBounds().pad(0.35));
        </script>
      </body>
    </html>
  `;

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigate(-1)}>
          <ArrowLeft size={22} color="#1F2937" />
        </TouchableOpacity>
        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle} numberOfLines={1}>Live Delivery Tracking</Text>
          <Text style={styles.headerSubtitle}>Order #{id}</Text>
        </View>
        <View style={styles.statusPill}>
          <Text style={styles.statusPillText}>{deliveryData.status}</Text>
        </View>
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {/* Leaflet Map with Live Courier Pin */}
        <View style={styles.mapCard}>
          <WebView
            ref={webViewRef}
            originWhitelist={["*"]}
            source={{ html: mapHtml }}
            style={{ width: "100%", height: 210 }}
            scrollEnabled={false}
          />
        </View>

        {/* Courier Driver Card (If Assigned) */}
        {deliveryData.courier ? (
          <View style={styles.courierCard}>
            <View style={styles.courierHeader}>
              <View style={styles.courierAvatar}>
                <Truck size={24} color="#FFFFFF" />
              </View>
              <View style={styles.courierMeta}>
                <View style={styles.courierNameRow}>
                  <Text style={styles.courierName} numberOfLines={1}>{deliveryData.courier.username}</Text>
                  <View style={styles.verifiedBadge}>
                    <ShieldCheck size={12} color="#15803D" />
                    <Text style={styles.verifiedText}>Verified</Text>
                  </View>
                </View>
                <Text style={styles.courierVehicle}>
                  {deliveryData.courier.vehicleType || "Motorcycle"} • {deliveryData.courier.vehiclePlate || "Courier"}
                </Text>
              </View>

              <TouchableOpacity
                style={styles.callCourierBtn}
                onPress={() => handleCall(deliveryData.courier.phoneNo)}
              >
                <Phone size={18} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            <View style={styles.etaRow}>
              <Clock size={14} color="#9333EA" />
              <Text style={styles.etaText}>
                {isDelivered
                  ? "Delivered successfully"
                  : isPickedUp
                  ? "In Transit — Rider is heading to delivery location"
                  : deliveryData.isScheduledFuture && deliveryData.rentalStartDate
                  ? `Scheduled Advance Delivery for ${deliveryData.rentalStartDate} — Rider accepted! Confirmation unlocks on that date.`
                  : "Assigned — Rider is heading to owner for pickup"}
              </Text>
            </View>
          </View>
        ) : (
          <View style={styles.waitingCourierCard}>
            <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 10 }}>
              <ActivityIndicator size="small" color="#9333EA" style={{ marginRight: 8 }} />
              <Text style={[styles.waitingCourierText, { flex: 1, marginLeft: 0 }]}>
                Waiting for a delivery partner to accept...
              </Text>
            </View>

            {/* Show status of sent courier requests */}
            {deliveryData.sentRequests && deliveryData.sentRequests.length > 0 && (
              <View style={{ width: "100%", marginBottom: 10 }}>
                <Text style={{ fontSize: 12, fontWeight: "700", color: "#374151", marginBottom: 6 }}>
                  Sent Delivery Requests ({deliveryData.sentRequests.length}):
                </Text>
                {deliveryData.sentRequests.map((req) => (
                  <View
                    key={req.requestId}
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                      alignItems: "center",
                      backgroundColor: "#F9FAFB",
                      padding: 8,
                      borderRadius: 10,
                      marginBottom: 5,
                      borderWidth: 1,
                      borderColor: "#E5E7EB",
                    }}
                  >
                    <Text style={{ fontSize: 12, fontWeight: "600", color: "#111827", flex: 1, marginRight: 8 }} numberOfLines={1}>
                      {req.courierName} ({req.vehicleType})
                    </Text>
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: "700",
                        color: req.status === "Declined" ? "#DC2626" : "#D97706",
                      }}
                    >
                      {req.status}
                    </Text>
                  </View>
                ))}
              </View>
            )}

            {/* Renter can tap Send on each nearby delivery partner row */}
            {isRenter && nearbyCouriers.length > 0 && (
              <View style={{ width: "100%", borderTopWidth: 1, borderTopColor: "#F3F4F6", paddingTop: 10 }}>
                <Text style={{ fontSize: 12, fontWeight: "700", color: "#6D28D9", marginBottom: 6 }}>
                  {resolveCityFromDelivery(deliveryData)} Delivery Services (Nearest First):
                </Text>
                {nearbyCouriers.map((c, idx) => {
                  const alreadyPending = (deliveryData.sentRequests || []).some(
                    (r) => r.courierId === c.userId && r.status === "Pending"
                  );
                  const isSendingThis = sendingCourierId === c.userId;
                  const distVal = c.distanceKm ?? c.distanceFromUserKm;
                  return (
                    <View
                      key={c.userId}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        padding: 10,
                        borderRadius: 10,
                        marginBottom: 6,
                        backgroundColor: alreadyPending ? "#F0FDF4" : "#FFFFFF",
                        borderWidth: 1,
                        borderColor: alreadyPending ? "#A7F3D0" : "#E5E7EB",
                      }}
                    >
                      <View style={{ flex: 1, marginRight: 8 }}>
                        <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 6 }}>
                          <Text style={{ fontSize: 12, fontWeight: "700", color: "#111827" }}>
                            {c.username} • {c.vehicleType}
                          </Text>
                          {idx === 0 && (
                            <View style={{ backgroundColor: "#DCFCE7", borderWidth: 1, borderColor: "#86EFAC", paddingHorizontal: 6, paddingVertical: 1, borderRadius: 6 }}>
                              <Text style={{ fontSize: 9, fontWeight: "800", color: "#15803D" }}>NEAREST</Text>
                            </View>
                          )}
                        </View>
                        <Text style={{ fontSize: 11, color: "#4338CA", fontWeight: "600", marginTop: 2 }} numberOfLines={1}>
                          📍 {c.city || resolveCityFromDelivery(deliveryData)}
                          {distVal !== null && distVal !== undefined ? ` • ${Number(distVal).toFixed(1)} km from pickup` : ""}
                        </Text>
                      </View>
                      <TouchableOpacity
                        disabled={alreadyPending || isSendingThis}
                        onPress={() => handleSendSingleCourier(c)}
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          justifyContent: "center",
                          backgroundColor: alreadyPending ? "#059669" : "#9333EA",
                          paddingHorizontal: 12,
                          paddingVertical: 8,
                          borderRadius: 8,
                          minWidth: 74,
                        }}
                      >
                        {isSendingThis ? (
                          <ActivityIndicator size="small" color="#FFFFFF" />
                        ) : alreadyPending ? (
                          <>
                            <Check size={12} color="#FFFFFF" strokeWidth={3} style={{ marginRight: 4 }} />
                            <Text style={{ color: "#FFFFFF", fontWeight: "700", fontSize: 11 }}>Sent ✓</Text>
                          </>
                        ) : (
                          <>
                            <Send size={12} color="#FFFFFF" style={{ marginRight: 4 }} />
                            <Text style={{ color: "#FFFFFF", fontWeight: "700", fontSize: 11 }}>Send</Text>
                          </>
                        )}
                      </TouchableOpacity>
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        )}

        {/* Condition Inspection Photos (Proof for Owner & Renter) */}
        {conditionPhotos.length > 0 && (
          <View style={styles.photosSection}>
            <View style={styles.photosSectionHeader}>
              <ShieldCheck size={18} color="#9333EA" />
              <Text style={styles.photosSectionTitle}>Courier Condition Inspection</Text>
            </View>
            <Text style={styles.photosSubtitle}>
              Timestamped photos taken by courier at pickup to verify initial item condition:
            </Text>
            <View style={styles.photosGrid}>
              {conditionPhotos.map((url, idx) => {
                const resolvedPhoto = url && url.startsWith("/") ? IMAGE_BASE_URL + url : url;
                return (
                  <View key={idx} style={styles.inspectionPhotoWrap}>
                    <Image source={{ uri: resolvedPhoto }} style={styles.inspectionPhoto} />
                    <View style={styles.photoIndexBadge}>
                      <Text style={styles.photoIndexText}>Photo {idx + 1}</Text>
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        )}

        {/* Delivery Details Card */}
        <View style={styles.detailsCard}>
          <Text style={styles.detailsCardTitle}>Delivery Summary</Text>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Product:</Text>
            <Text style={styles.detailVal}>{deliveryData.product?.title || "Rental Item"}</Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Pickup Address:</Text>
            <Text style={styles.detailVal}>{deliveryData.pickupAddress}</Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Delivery Address:</Text>
            <Text style={styles.detailVal}>{deliveryData.dropoffAddress}</Text>
          </View>

          {deliveryData.bookedForOther && deliveryData.recipientName && (
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Family / Recipient:</Text>
              <Text style={[styles.detailVal, { color: "#7C3AED", fontWeight: "700" }]}>
                {deliveryData.recipientName} ({deliveryData.recipientPhone || "—"})
              </Text>
            </View>
          )}

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Delivery Fee:</Text>
            <Text style={[styles.detailVal, { color: "#15803D", fontWeight: "700" }]}>
              Rs. {deliveryData.deliveryFee}
            </Text>
          </View>
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F9FAFB",
  },
  centerContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#F3F4F6",
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#F3F4F6",
    justifyContent: "center",
    alignItems: "center",
  },
  headerTitleWrap: {
    flex: 1,
    marginLeft: 12,
    marginRight: 8,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#111827",
  },
  headerSubtitle: {
    fontSize: 12,
    color: "#6B7280",
  },
  statusPill: {
    backgroundColor: "#F3E8FF",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusPillText: {
    color: "#9333EA",
    fontSize: 12,
    fontWeight: "700",
  },
  content: {
    flex: 1,
    paddingHorizontal: 16,
  },
  mapCard: {
    borderRadius: 18,
    overflow: "hidden",
    marginTop: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  courierCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 16,
    marginTop: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  courierHeader: {
    flexDirection: "row",
    alignItems: "center",
  },
  courierAvatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: "#9333EA",
    justifyContent: "center",
    alignItems: "center",
  },
  courierMeta: {
    flex: 1,
    marginLeft: 12,
    marginRight: 8,
  },
  courierNameRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
  },
  courierName: {
    fontSize: 15,
    fontWeight: "700",
    color: "#111827",
    flexShrink: 1,
  },
  verifiedBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#DCFCE7",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    gap: 3,
  },
  verifiedText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#15803D",
  },
  courierVehicle: {
    fontSize: 12,
    color: "#6B7280",
    marginTop: 3,
  },
  callCourierBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#10B981",
    justifyContent: "center",
    alignItems: "center",
  },
  etaRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#F3F4F6",
    gap: 6,
  },
  etaText: {
    flex: 1,
    fontSize: 12,
    fontWeight: "600",
    color: "#6B21A8",
    lineHeight: 17,
  },
  waitingCourierCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 16,
    marginTop: 14,
    flexDirection: "column",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  waitingCourierText: {
    fontSize: 13,
    color: "#6B7280",
    fontWeight: "600",
  },
  photosSection: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 16,
    marginTop: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  photosSectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  photosSectionTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#111827",
  },
  photosSubtitle: {
    fontSize: 12,
    color: "#6B7280",
    marginTop: 4,
    marginBottom: 10,
  },
  photosGrid: {
    flexDirection: "row",
    gap: 10,
  },
  inspectionPhotoWrap: {
    flex: 1,
    height: 80,
    borderRadius: 10,
    overflow: "hidden",
    position: "relative",
  },
  inspectionPhoto: {
    width: "100%",
    height: "100%",
  },
  photoIndexBadge: {
    position: "absolute",
    bottom: 4,
    left: 4,
    backgroundColor: "rgba(0,0,0,0.6)",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  photoIndexText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "600",
  },
  detailsCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 16,
    marginTop: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  detailsCardTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#111827",
    marginBottom: 10,
  },
  detailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: "#F3F4F6",
  },
  detailLabel: {
    fontSize: 12,
    color: "#6B7280",
  },
  detailVal: {
    fontSize: 12,
    color: "#1F2937",
    fontWeight: "600",
    maxWidth: "60%",
    textAlign: "right",
  },
  backHomeBtn: {
    marginTop: 16,
    backgroundColor: "#9333EA",
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 12,
  },
  backHomeText: {
    color: "#FFFFFF",
    fontWeight: "700",
  },
});
