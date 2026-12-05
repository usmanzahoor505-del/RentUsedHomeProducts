import React, { useState, useEffect, useRef, useMemo } from "react";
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
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigate, useParams } from "react-router";
import {
  ArrowLeft,
  Phone,
  CheckCircle2,
  Navigation,
  Package,
  AlertCircle,
  ArrowUp,
  MapPin,
  Calendar,
} from "lucide-react-native";
import { WebView } from "react-native-webview";
import { useUser } from "../context/UserContext";
import api, { IMAGE_BASE_URL } from "../utils/api";

export default function CourierDeliveryScreen() {
  const navigate = useNavigate();
  const { id } = useParams(); // deliveryId
  const { userId, courierLat, courierLng, setCourierLat, setCourierLng } = useUser();

  const [delivery, setDelivery] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const webViewRef = useRef(null);

  useEffect(() => {
    fetchDeliveryDetails();
    const interval = setInterval(() => {
      streamLiveLocation();
    }, 10000);
    return () => clearInterval(interval);
  }, [id]);

  const fetchDeliveryDetails = async () => {
    try {
      const res = await api.get(`/deliveries/${id}`);
      const del = res.data?.delivery || res.data;
      setDelivery(del);
    } catch (error) {
      console.error("Failed to load delivery details:", error);
      Alert.alert("Error", "Could not load delivery details.");
    } finally {
      setIsLoading(false);
    }
  };

  const streamLiveLocation = async (customLat, customLng) => {
    if (!delivery || delivery.status === "Delivered") return;
    const lat = customLat || courierLat || delivery.courierLatitude || delivery.pickupLatitude || 33.5973;
    const lng = customLng || courierLng || delivery.courierLongitude || delivery.pickupLongitude || 73.0479;
    try {
      await api.post(`/deliveries/${id}/location`, { latitude: lat, longitude: lng });
      if (userId) {
        await api.put(`/users/${userId}/location`, { latitude: lat, longitude: lng });
      }
    } catch (e) {}
  };

  const handleWebViewMessage = (event) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === "LIVE_COURIER_GPS" && data.lat && data.lng) {
        const lat = parseFloat(data.lat);
        const lng = parseFloat(data.lng);
        setCourierLat(lat);
        setCourierLng(lng);
        streamLiveLocation(lat, lng);
      }
    } catch (e) {}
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

  const handleOpenMaps = (address, lat, lng) => {
    const url =
      lat && lng
        ? `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`
        : `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address || "Pakistan")}`;
    Linking.openURL(url).catch(() => {
      Alert.alert("Error", "Cannot open maps.");
    });
  };

  const isFutureScheduled = (() => {
    if (!delivery) return false;
    if (delivery.isScheduledFuture) return true;
    if (delivery.rentalStartDate) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const start = new Date(delivery.rentalStartDate + "T00:00:00");
      return start > today;
    }
    return false;
  })();

  // Step 1: Direct 1-tap pickup confirmation (Advance booking date gated)
  const handleConfirmPickup = async () => {
    if (isFutureScheduled) {
      Alert.alert(
        "Advance Booking",
        `This is an advance booking. You can confirm delivery on the delivery date (${delivery.rentalStartDate}).`
      );
      return;
    }
    setSubmitting(true);
    try {
      await api.post(`/deliveries/${id}/pickup`, {});
      Alert.alert("Pickup Confirmed", "Item picked up from owner. You are now heading to dropoff.");
      fetchDeliveryDetails();
    } catch (error) {
      const msg = error.response?.data?.message || "Could not confirm pickup. Please try again.";
      Alert.alert("Pickup Notice", msg);
    } finally {
      setSubmitting(false);
    }
  };

  // Step 2: Direct 1-tap dropoff confirmation (Advance booking date gated)
  const handleConfirmDropoff = async () => {
    if (isFutureScheduled) {
      Alert.alert(
        "Advance Booking",
        `This is an advance booking. You can confirm delivery on the delivery date (${delivery.rentalStartDate}).`
      );
      return;
    }
    setSubmitting(true);
    try {
      await api.post(`/deliveries/${id}/dropoff`, {});
      Alert.alert(
        "Delivery Completed",
        "The item has been marked as Delivered and the renter has been notified.",
        [
          {
            text: "Back to Jobs",
            onPress: () => navigate("/courier-home"),
          },
        ]
      );
      fetchDeliveryDetails();
    } catch (error) {
      const msg = error.response?.data?.message || "Could not confirm delivery. Please try again.";
      Alert.alert("Delivery Notice", msg);
    } finally {
      setSubmitting(false);
    }
  };

  const pickupLat = delivery?.pickupLatitude || 33.5973;
  const pickupLng = delivery?.pickupLongitude || 73.0479;
  const dropLat = delivery?.dropoffLatitude || 33.6;
  const dropLng = delivery?.dropoffLongitude || 73.055;
  const riderLat = delivery?.courierLatitude || pickupLat;
  const riderLng = delivery?.courierLongitude || pickupLng;

  const mapHtml = useMemo(
    () => `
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
            var map = L.map('map', { zoomControl: false, attributionControl: false }).setView([${riderLat}, ${riderLng}], 13);
            L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(map);

            var pickupIcon = L.divIcon({
              html: '<div style="background:#9333EA;color:#fff;width:32px;height:32px;border-radius:16px;display:flex;align-items:center;justify-content:center;font-size:14px;border:2.5px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.3);">🏠</div>',
              iconSize: [32, 32],
              iconAnchor: [16, 16]
            });
            L.marker([${pickupLat}, ${pickupLng}], { icon: pickupIcon }).addTo(map).bindPopup("Pickup (Owner)");

            var dropIcon = L.divIcon({
              html: '<div style="background:#F97316;color:#fff;width:32px;height:32px;border-radius:16px;display:flex;align-items:center;justify-content:center;font-size:14px;border:2.5px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.3);">📍</div>',
              iconSize: [32, 32],
              iconAnchor: [16, 16]
            });
            L.marker([${dropLat}, ${dropLng}], { icon: dropIcon }).addTo(map).bindPopup("Dropoff (Renter)");

            var riderIcon = L.divIcon({
              html: '<div style="background:#22C55E;color:#fff;width:36px;height:36px;border-radius:18px;display:flex;align-items:center;justify-content:center;font-size:18px;border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.35);">🚲</div>',
              iconSize: [36, 36],
              iconAnchor: [18, 18]
            });
            L.marker([${riderLat}, ${riderLng}], { icon: riderIcon }).addTo(map).bindPopup("You (Courier)");

            map.fitBounds([[${pickupLat}, ${pickupLng}], [${dropLat}, ${dropLng}], [${riderLat}, ${riderLng}]], { padding: [30, 30], maxZoom: 15 });

            if (navigator.geolocation) {
              navigator.geolocation.getCurrentPosition(function(pos) {
                window.ReactNativeWebView.postMessage(JSON.stringify({
                  type: 'LIVE_COURIER_GPS',
                  lat: pos.coords.latitude,
                  lng: pos.coords.longitude
                }));
              }, function() {}, { enableHighAccuracy: true });
            }
          </script>
        </body>
      </html>
    `,
    [pickupLat, pickupLng, dropLat, dropLng, riderLat, riderLng]
  );

  if (isLoading) {
    return (
      <SafeAreaView style={styles.centerContainer}>
        <ActivityIndicator size="large" color="#9333EA" />
        <Text style={{ marginTop: 12, color: "#6B7280" }}>Loading delivery details...</Text>
      </SafeAreaView>
    );
  }

  if (!delivery) {
    return (
      <SafeAreaView style={styles.centerContainer}>
        <AlertCircle size={44} color="#DC2626" />
        <Text style={{ marginTop: 12, fontSize: 16, fontWeight: "700", color: "#111827" }}>
          Delivery not found
        </Text>
        <Text style={{ marginTop: 4, color: "#6B7280", textAlign: "center", paddingHorizontal: 24 }}>
          Could not load this delivery job. Please go back and refresh.
        </Text>
        <TouchableOpacity
          style={{ marginTop: 18, backgroundColor: "#9333EA", paddingHorizontal: 20, paddingVertical: 11, borderRadius: 12 }}
          onPress={() => navigate("/courier-home")}
        >
          <Text style={{ color: "#FFFFFF", fontWeight: "700" }}>Back to Jobs</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  const isPickedUp =
    delivery.status === "InTransit" ||
    delivery.status === "PickedUp" ||
    delivery.status === "Delivered";
  const isDelivered = delivery.status === "Delivered";

  const recipientLabel =
    delivery.bookedForOther && delivery.recipientName
      ? delivery.recipientName
      : delivery.renter?.username || "Renter";

  return (
    <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigate("/courier-home")}>
          <ArrowLeft size={22} color="#1F2937" />
        </TouchableOpacity>
        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            Delivery #{delivery.deliveryId}
          </Text>
          <Text style={styles.headerSubtitle}>
            Status: <Text style={{ color: "#9333EA", fontWeight: "700" }}>{delivery.status}</Text>
          </Text>
        </View>
        <View style={styles.feeHeaderBadge}>
          <Text style={styles.feeHeaderAmount}>Rs. {Math.round(Number(delivery.deliveryFee || 0))}</Text>
        </View>
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {/* Progress Tracker */}
        <View style={styles.trackerCard}>
          <View style={styles.trackerStep}>
            <View style={[styles.stepCircle, styles.stepCompleted]}>
              <CheckCircle2 size={16} color="#FFFFFF" />
            </View>
            <Text style={styles.stepTitle}>Assigned</Text>
          </View>

          <View style={[styles.stepConnector, isPickedUp && styles.connectorActive]} />

          <View style={styles.trackerStep}>
            <View style={[styles.stepCircle, isPickedUp ? styles.stepCompleted : styles.stepCurrent]}>
              {isPickedUp ? <CheckCircle2 size={16} color="#FFFFFF" /> : <Text style={styles.stepNum}>2</Text>}
            </View>
            <Text style={styles.stepTitle}>In Transit</Text>
          </View>

          <View style={[styles.stepConnector, isDelivered && styles.connectorActive]} />

          <View style={styles.trackerStep}>
            <View style={[styles.stepCircle, isDelivered ? styles.stepCompleted : styles.stepPending]}>
              {isDelivered ? <CheckCircle2 size={16} color="#FFFFFF" /> : <Text style={styles.stepNum}>3</Text>}
            </View>
            <Text style={styles.stepTitle}>Delivered</Text>
          </View>
        </View>

        {/* Live Route Map */}
        <View style={styles.mapCard}>
          <WebView
            ref={webViewRef}
            originWhitelist={["*"]}
            source={{ html: mapHtml }}
            style={{ width: "100%", height: 185 }}
            scrollEnabled={false}
            geolocationEnabled={true}
            onMessage={handleWebViewMessage}
          />
        </View>

        {/* Advance Booking Amber Lock Banner */}
        {isFutureScheduled && !isDelivered && (
          <View style={styles.advanceBanner}>
            <Calendar size={20} color="#D97706" style={{ marginRight: 10, marginTop: 1 }} />
            <View style={{ flex: 1 }}>
              <Text style={styles.advanceTitle}>
                Advance Booking — Scheduled for {delivery.rentalStartDate}
              </Text>
              <Text style={styles.advanceDesc}>
                This is an advance booking. You can confirm delivery on the delivery date ({delivery.rentalStartDate}).
              </Text>
            </View>
          </View>
        )}

        {/* Product Summary Card */}
        <View style={styles.productCard}>
          <View style={styles.productThumbWrap}>
            {delivery.product?.primaryImage ? (
              <Image
                source={{
                  uri: delivery.product.primaryImage.startsWith("/")
                    ? IMAGE_BASE_URL + delivery.product.primaryImage
                    : delivery.product.primaryImage,
                }}
                style={styles.productThumb}
              />
            ) : (
              <Package size={26} color="#9333EA" />
            )}
          </View>
          <View style={styles.productMeta}>
            <Text style={styles.productTitle} numberOfLines={2}>
              {delivery.product?.title || "Rental Package"}
            </Text>
            <Text style={styles.productPrice}>
              {delivery.rentalStartDate
                ? `Delivery Date: ${delivery.rentalStartDate}`
                : `Rs. ${delivery.product?.pricePerDay || 0}/day`}
            </Text>
          </View>
        </View>

        {/* STEP 1: PICKUP FROM OWNER */}
        <View style={[styles.actionSection, isPickedUp && styles.sectionFinished]}>
          <View style={styles.sectionHeaderRow}>
            <View style={[styles.sectionNum, { backgroundColor: isPickedUp ? "#10B981" : "#9333EA" }]}>
              {isPickedUp ? <CheckCircle2 size={14} color="#FFFFFF" /> : <Text style={styles.sectionNumText}>1</Text>}
            </View>
            <Text style={styles.sectionHeading}>
              {isPickedUp ? "Pickup Completed" : "Step 1: Pick Up from Owner"}
            </Text>
          </View>

          <View style={styles.pickupHighlightBox}>
            <View style={styles.pickupCircle}>
              <ArrowUp size={13} color="#FFFFFF" strokeWidth={2.5} />
            </View>
            <View style={{ flex: 1, marginLeft: 10 }}>
              <Text style={styles.pickupBoxLabel}>
                PICKUP FROM ({delivery.owner?.username || "Owner"})
              </Text>
              <Text style={styles.boxAddressText}>
                {delivery.pickupAddress || `${delivery.owner?.city || "Pakistan"}`}
              </Text>
            </View>
            <View style={styles.contactActions}>
              <TouchableOpacity
                style={styles.actionCircleBtn}
                onPress={() => handleCall(delivery.owner?.phoneNo)}
              >
                <Phone size={17} color="#9333EA" />
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.actionCircleBtn}
                onPress={() => handleOpenMaps(delivery.pickupAddress, delivery.pickupLatitude, delivery.pickupLongitude)}
              >
                <Navigation size={17} color="#9333EA" />
              </TouchableOpacity>
            </View>
          </View>

          {!isPickedUp && (
            <TouchableOpacity
              style={[
                styles.primaryActionBtn,
                (submitting || isFutureScheduled) && styles.btnDisabled,
              ]}
              onPress={handleConfirmPickup}
              disabled={submitting || isFutureScheduled}
              activeOpacity={0.85}
            >
              {submitting ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryActionBtnText} numberOfLines={1}>
                  {isFutureScheduled
                    ? `Confirm Available on ${delivery.rentalStartDate}`
                    : "Confirm Pickup & Start Delivery"}
                </Text>
              )}
            </TouchableOpacity>
          )}
        </View>

        {/* STEP 2: DELIVER TO RENTER / RECIPIENT */}
        <View style={[styles.actionSection, !isPickedUp && styles.sectionDisabled]}>
          <View style={styles.sectionHeaderRow}>
            <View style={[styles.sectionNum, { backgroundColor: isDelivered ? "#10B981" : "#F97316" }]}>
              {isDelivered ? <CheckCircle2 size={14} color="#FFFFFF" /> : <Text style={styles.sectionNumText}>2</Text>}
            </View>
            <Text style={styles.sectionHeading}>
              {isDelivered ? "Delivery Completed" : "Step 2: Drop Off to Recipient"}
            </Text>
          </View>

          <View style={styles.dropoffHighlightBox}>
            <View style={styles.dropoffCircle}>
              <MapPin size={13} color="#FFFFFF" strokeWidth={2.5} />
            </View>
            <View style={{ flex: 1, marginLeft: 10 }}>
              <Text style={styles.dropoffBoxLabel}>
                DROP OFF TO ({recipientLabel})
              </Text>
              {delivery.bookedForOther && (
                <Text style={styles.recipientSub}>
                  Booked by {delivery.renter?.username} • Phone: {delivery.recipientPhone || delivery.renter?.phoneNo}
                </Text>
              )}
              <Text style={styles.boxAddressText}>
                {delivery.dropoffAddress || `${delivery.renter?.city || "Pakistan"}`}
              </Text>
            </View>
            <View style={styles.contactActions}>
              <TouchableOpacity
                style={[styles.actionCircleBtn, { backgroundColor: "#FFEDD5" }]}
                onPress={() => handleCall(delivery.recipientPhone || delivery.renter?.phoneNo)}
                disabled={!isPickedUp}
              >
                <Phone size={17} color={isPickedUp ? "#EA580C" : "#D1D5DB"} />
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.actionCircleBtn, { backgroundColor: "#FFEDD5" }]}
                onPress={() => handleOpenMaps(delivery.dropoffAddress, delivery.dropoffLatitude, delivery.dropoffLongitude)}
                disabled={!isPickedUp}
              >
                <Navigation size={17} color={isPickedUp ? "#EA580C" : "#D1D5DB"} />
              </TouchableOpacity>
            </View>
          </View>

          {isPickedUp && !isDelivered && (
            <TouchableOpacity
              style={[
                styles.completeActionBtn,
                (submitting || isFutureScheduled) && styles.btnDisabled,
              ]}
              onPress={handleConfirmDropoff}
              disabled={submitting || isFutureScheduled}
              activeOpacity={0.85}
            >
              {submitting ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryActionBtnText} numberOfLines={1}>
                  {isFutureScheduled
                    ? `Confirm Available on ${delivery.rentalStartDate}`
                    : "Confirm Dropoff & Complete Delivery"}
                </Text>
              )}
            </TouchableOpacity>
          )}

          {isDelivered && (
            <View style={styles.deliveredSuccessBanner}>
              <CheckCircle2 size={22} color="#10B981" />
              <Text style={styles.deliveredSuccessText}>Successfully Delivered!</Text>
            </View>
          )}
        </View>

        <View style={{ height: 32 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F5F6FA",
  },
  centerContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#F5F6FA",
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
    marginTop: 1,
  },
  feeHeaderBadge: {
    backgroundColor: "#E8F8EE",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  feeHeaderAmount: {
    color: "#16A34A",
    fontSize: 14,
    fontWeight: "800",
  },
  content: {
    flex: 1,
    paddingHorizontal: 16,
  },
  trackerCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 16,
    marginTop: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  trackerStep: {
    alignItems: "center",
    width: 72,
  },
  stepCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: "center",
    alignItems: "center",
  },
  stepCompleted: {
    backgroundColor: "#10B981",
  },
  stepCurrent: {
    backgroundColor: "#9333EA",
  },
  stepPending: {
    backgroundColor: "#E5E7EB",
  },
  stepNum: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  stepTitle: {
    fontSize: 11,
    fontWeight: "600",
    color: "#374151",
    marginTop: 6,
    textAlign: "center",
  },
  stepConnector: {
    flex: 1,
    height: 3,
    backgroundColor: "#E5E7EB",
    marginBottom: 16,
  },
  connectorActive: {
    backgroundColor: "#10B981",
  },
  mapCard: {
    borderRadius: 16,
    overflow: "hidden",
    marginTop: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  advanceBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: "#FFFBEB",
    borderWidth: 1.5,
    borderColor: "#FDE68A",
    borderRadius: 14,
    padding: 12,
    marginTop: 14,
  },
  advanceTitle: {
    fontSize: 13,
    fontWeight: "800",
    color: "#92400E",
  },
  advanceDesc: {
    fontSize: 12,
    color: "#B45309",
    marginTop: 3,
    lineHeight: 17,
  },
  productCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 14,
    marginTop: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  productThumbWrap: {
    width: 50,
    height: 50,
    borderRadius: 10,
    backgroundColor: "#F3E8FF",
    justifyContent: "center",
    alignItems: "center",
    overflow: "hidden",
  },
  productThumb: {
    width: 50,
    height: 50,
    borderRadius: 10,
  },
  productMeta: {
    marginLeft: 12,
    flex: 1,
  },
  productTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#111827",
  },
  productPrice: {
    fontSize: 12,
    color: "#6B7280",
    marginTop: 2,
  },
  actionSection: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 16,
    marginTop: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  sectionFinished: {
    borderColor: "#D1FAE5",
    backgroundColor: "#F0FDF4",
  },
  sectionDisabled: {
    opacity: 0.55,
  },
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  sectionNum: {
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
  },
  sectionNumText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "bold",
  },
  sectionHeading: {
    flex: 1,
    fontSize: 15,
    fontWeight: "700",
    color: "#111827",
  },
  pickupHighlightBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: "#FAF0FF",
    borderRadius: 14,
    padding: 12,
    marginTop: 12,
  },
  pickupCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "#A855F7",
    justifyContent: "center",
    alignItems: "center",
    marginTop: 1,
  },
  pickupBoxLabel: {
    fontSize: 11,
    fontWeight: "800",
    color: "#9333EA",
  },
  dropoffHighlightBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: "#FFF5EB",
    borderRadius: 14,
    padding: 12,
    marginTop: 12,
  },
  dropoffCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "#F97316",
    justifyContent: "center",
    alignItems: "center",
    marginTop: 1,
  },
  dropoffBoxLabel: {
    fontSize: 11,
    fontWeight: "800",
    color: "#EA580C",
  },
  recipientSub: {
    fontSize: 11,
    fontWeight: "600",
    color: "#7C3AED",
    marginTop: 2,
  },
  boxAddressText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#111827",
    marginTop: 3,
    lineHeight: 19,
  },
  contactActions: {
    flexDirection: "row",
    gap: 6,
    marginLeft: 8,
  },
  actionCircleBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#F3E8FF",
    justifyContent: "center",
    alignItems: "center",
  },
  primaryActionBtn: {
    backgroundColor: "#9333EA",
    borderRadius: 14,
    height: 48,
    paddingHorizontal: 14,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 14,
  },
  completeActionBtn: {
    backgroundColor: "#10B981",
    borderRadius: 14,
    height: 48,
    paddingHorizontal: 14,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 14,
  },
  btnDisabled: {
    opacity: 0.55,
  },
  primaryActionBtnText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  deliveredSuccessBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#ECFDF5",
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: 12,
    marginTop: 12,
    gap: 8,
  },
  deliveredSuccessText: {
    color: "#059669",
    fontWeight: "700",
    fontSize: 14,
    flexShrink: 1,
  },
});
