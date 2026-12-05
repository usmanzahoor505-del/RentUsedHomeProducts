import React, { useState, useEffect, useRef } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Alert,
  Switch,
  Image,
  RefreshControl,
  Dimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigate } from "react-router";
import {
  Truck,
  MapPin,
  Navigation,
  Clock,
  CheckCircle,
  Package,
  Phone,
  ArrowRight,
  LogOut,
  RefreshCw,
  User,
  ShieldCheck,
  ChevronRight,
  Edit3,
  XCircle,
  Bell,
} from "lucide-react-native";
import { WebView } from "react-native-webview";
import { useUser } from "../context/UserContext";
import api, { API_URL, IMAGE_BASE_URL } from "../utils/api";
import { getCityCoords, requestLocationPermission, fetchUserCurrentLocation } from "../utils/locationUtils";

const { width } = Dimensions.get("window");

export default function CourierHomeScreen() {
  const navigate = useNavigate();
  const { 
    userId, 
    userName, 
    userCity, 
    userPhone, 
    vehicleType, 
    vehiclePlate, 
    courierLat: contextLat,
    setCourierLat: setContextLat,
    courierLng: contextLng,
    setCourierLng: setContextLng,
    isOnline, 
    setIsOnline, 
    setIsLoggedIn,
    setUserRole,
  } = useUser();

  const cityCoords = getCityCoords(userCity);
  const [courierLat, setCourierLat] = useState(contextLat || cityCoords.latitude);
  const [courierLng, setCourierLng] = useState(contextLng || cityCoords.longitude);
  const [isGpsActive, setIsGpsActive] = useState(false);

  const [availableDeliveries, setAvailableDeliveries] = useState([]);
  const [activeDelivery, setActiveDelivery] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [acceptingId, setAcceptingId] = useState(null);
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);

  const webViewRef = useRef(null);

  useEffect(() => {
    initGpsAndFetch();
    const interval = setInterval(() => {
      fetchCourierData(courierLat, courierLng, false);
    }, 10000);
    return () => clearInterval(interval);
  }, [userCity, userId]);

  const initGpsAndFetch = async () => {
    let activeLat = courierLat;
    let activeLng = courierLng;
    try {
      const loc = await fetchUserCurrentLocation(userCity || "Rawalpindi");
      if (loc && loc.latitude && loc.longitude) {
        activeLat = loc.latitude;
        activeLng = loc.longitude;
        setCourierLat(activeLat);
        setCourierLng(activeLng);
        setIsGpsActive(true);
        if (setContextLat) setContextLat(activeLat);
        if (setContextLng) setContextLng(activeLng);
        if (userId) {
          api.put(`/users/${userId}/location`, { latitude: activeLat, longitude: activeLng }).catch(() => {});
        }
      }
    } catch (e) {}
    fetchCourierData(activeLat, activeLng, true);
  };

  const fetchCourierData = async (latArg, lngArg, showSpinner = true) => {
    if (showSpinner) setIsLoading(true);
    const activeLat = latArg !== undefined ? latArg : courierLat;
    const activeLng = lngArg !== undefined ? lngArg : courierLng;
    try {
      // 1. Fetch ONLY received delivery requests for this courier (destroyed automatically if another courier accepts!)
      const courierParam = userId ? `courierId=${userId}&` : "";
      const resAvail = await api.get(
        `/deliveries/available?${courierParam}lat=${activeLat}&lng=${activeLng}&city=${userCity || "Rawalpindi"}`
      );
      setAvailableDeliveries(resAvail.data || []);

      // 2. Fetch active delivery for this courier
      if (userId) {
        const resActive = await api.get(`/deliveries/active/${userId}`);
        const act = resActive.data?.hasActive ? (resActive.data.delivery || resActive.data) : null;
        setActiveDelivery(act);

        // 3. Fetch unread notification count for delivery role bell badge
        const resUnread = await api.get(`/notification/unread-count/${userId}`).catch(() => null);
        if (resUnread?.data !== undefined) {
          setUnreadNotifCount(resUnread.data?.unreadCount || 0);
        }
      }
    } catch (error) {
      console.error("Failed to load courier data:", error);
    } finally {
      if (showSpinner) setIsLoading(false);
      setRefreshing(false);
    }
  };

  const handleRefresh = () => {
    setRefreshing(true);
    fetchCourierData(courierLat, courierLng);
  };

  const handleRecalibrateGps = async () => {
    try {
      const granted = await requestLocationPermission();
      if (granted && webViewRef.current) {
        webViewRef.current.reload();
      }
      fetchCourierData(courierLat, courierLng);
    } catch(e) {}
  };

  const handleWebViewMessage = async (event) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === "LIVE_COURIER_GPS" && data.lat && data.lng) {
        const lat = parseFloat(data.lat);
        const lng = parseFloat(data.lng);
        setCourierLat(lat);
        setCourierLng(lng);
        setIsGpsActive(true);
        if (setContextLat) setContextLat(lat);
        if (setContextLng) setContextLng(lng);

        if (userId) {
          await api.put(`/users/${userId}/location`, {
            latitude: lat,
            longitude: lng,
          });
        }
        fetchCourierData(lat, lng);
      }
    } catch(err) {}
  };

  const handleToggleOnline = async (val) => {
    setIsOnline(val);
    try {
      if (userId) {
        await api.put(`/users/${userId}/courier-status`, {
          isOnline: val,
          latitude: courierLat,
          longitude: courierLng,
        });
      }
    } catch (e) {
      console.warn("Failed to sync online status:", e.message);
    }
  };

  const handleAcceptDelivery = async (deliveryId) => {
    if (!userId) {
      Alert.alert("Error", "Please log in to accept delivery jobs.");
      return;
    }
    setAcceptingId(deliveryId);
    try {
      const res = await api.post(`/deliveries/${deliveryId}/accept`, {
        courierId: userId,
      });
      Alert.alert(
        "Delivery Accepted! 🚀",
        res.data?.message || "You have been assigned to this delivery. The renter has been notified and the request has been removed from all other delivery partners.",
        [
          {
            text: "View Active Job",
            onPress: () => navigate(`/courier-delivery/${deliveryId}`),
          },
        ]
      );
      fetchCourierData();
    } catch (error) {
      const msg = error.response?.data?.message || "Failed to accept delivery.";
      Alert.alert("Already Taken / Error", msg);
      fetchCourierData();
    } finally {
      setAcceptingId(null);
    }
  };

  const handleDeclineDelivery = (deliveryId) => {
    Alert.alert(
      "Decline Request?",
      "Remove this delivery request from your list? Other nearby delivery partners will still be able to accept it.",
      [
        { text: "Keep", style: "cancel" },
        {
          text: "Decline",
          style: "destructive",
          onPress: async () => {
            try {
              await api.post(`/deliveries/${deliveryId}/decline`, { courierId: userId });
              setAvailableDeliveries((prev) => prev.filter((d) => d.deliveryId !== deliveryId));
            } catch (error) {
              Alert.alert("Error", error.response?.data?.message || "Failed to decline request.");
            }
          },
        },
      ]
    );
  };

  const handleLogout = () => {
    Alert.alert("Logout", "Are you sure you want to log out?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Logout",
        style: "destructive",
        onPress: () => {
          setIsLoggedIn(false);
          navigate("/login");
        },
      },
    ]);
  };

  const escJs = (s) => String(s || "").replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/'/g, "\\'").replace(/\n/g, " ");

  // Leaflet HTML showing Courier location & available delivery pickup pins
  const markersJs = availableDeliveries
    .filter((d) => d.pickupLatitude && d.pickupLongitude)
    .map(
      (d) => `
      L.marker([${d.pickupLatitude}, ${d.pickupLongitude}], {
        icon: L.divIcon({
          className: 'custom-icon',
          html: '<div style="background-color: #9333EA; color: white; width: 32px; height: 32px; border-radius: 16px; display: flex; align-items: center; justify-content: center; font-weight: bold; border: 2px solid white; box-shadow: 0 2px 6px rgba(0,0,0,0.3);">📦</div>',
          iconSize: [32, 32],
          iconAnchor: [16, 16]
        })
      }).addTo(map).bindPopup("<b>${escJs(d.product?.title || 'Package')}</b><br>Fee: Rs. ${d.deliveryFee}<br>Pickup: ${escJs(d.owner?.username || 'Owner')}");
    `
    )
    .join("\n");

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

          // Rider GPS Pin
          var riderIcon = L.divIcon({
            className: 'rider-icon',
            html: '<div style="background-color: #10B981; color: white; width: 36px; height: 36px; border-radius: 18px; display: flex; align-items: center; justify-content: center; font-size: 18px; border: 3px solid white; box-shadow: 0 3px 8px rgba(0,0,0,0.4);">🛵</div>',
            iconSize: [36, 36],
            iconAnchor: [18, 18]
          });
          L.marker([${courierLat}, ${courierLng}], { icon: riderIcon }).addTo(map).bindPopup("<b>Your Location</b> (Rider)");

          // Available Deliveries Markers
          ${markersJs}

          // Live Device GPS Acquisition
          if (navigator.geolocation) {
            navigator.geolocation.getCurrentPosition(function(pos) {
              window.ReactNativeWebView.postMessage(JSON.stringify({
                type: 'LIVE_COURIER_GPS',
                lat: pos.coords.latitude,
                lng: pos.coords.longitude
              }));
            }, function(err) {}, { enableHighAccuracy: true });
          }
        </script>
      </body>
    </html>
  `;

  return (
    <SafeAreaView style={styles.container}>
      {/* Top Header */}
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <TouchableOpacity
            style={styles.riderProfileRow}
            onPress={() => navigate("/courier-info")}
            activeOpacity={0.8}
          >
            <View style={styles.riderAvatar}>
              <Truck size={22} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1 }}>
              <View style={styles.nameRow}>
                <Text style={styles.riderName} numberOfLines={1}>{userName || "Rider"}</Text>
                <View style={styles.roleBadge}>
                  <Text style={styles.roleBadgeText}>Courier</Text>
                </View>
              </View>
              <View style={styles.vehicleRow}>
                <Text style={styles.vehicleText} numberOfLines={1}>
                  {vehicleType || "Motorcycle"} {vehiclePlate ? `• ${vehiclePlate}` : ""}
                </Text>
              </View>
            </View>
          </TouchableOpacity>

          <View style={styles.headerRightActions}>
            <TouchableOpacity
              style={{
                width: 38,
                height: 38,
                borderRadius: 19,
                backgroundColor: "#FAF5FF",
                justifyContent: "center",
                alignItems: "center",
                borderWidth: 1,
                borderColor: "#E9D5FF",
              }}
              onPress={() => navigate("/notifications")}
              activeOpacity={0.8}
            >
              <Bell size={18} color="#9333EA" />
              {unreadNotifCount > 0 && (
                <View
                  style={{
                    position: "absolute",
                    top: -2,
                    right: -2,
                    minWidth: 18,
                    height: 18,
                    borderRadius: 9,
                    backgroundColor: "#EF4444",
                    justifyContent: "center",
                    alignItems: "center",
                    paddingHorizontal: 4,
                  }}
                >
                  <Text style={{ color: "#FFFFFF", fontSize: 10, fontWeight: "800" }}>
                    {unreadNotifCount > 9 ? "9+" : unreadNotifCount}
                  </Text>
                </View>
              )}
            </TouchableOpacity>

            <TouchableOpacity 
              style={styles.vehicleInfoBtn} 
              onPress={() => navigate("/courier-info")}
              activeOpacity={0.8}
            >
              <Edit3 size={13} color="#9333EA" style={{ marginRight: 4 }} />
              <Text style={styles.vehicleInfoBtnText}>Info</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
              <LogOut size={18} color="#EF4444" />
            </TouchableOpacity>
          </View>
        </View>

        {/* Online Status & Customer Switch Bar */}
        <View style={styles.statusBar}>
          <View style={styles.statusToggleContainer}>
            <View style={[styles.statusDot, isOnline ? styles.dotOnline : styles.dotOffline]} />
            <Text style={styles.statusLabel}>{isOnline ? "Online & Ready" : "Offline"}</Text>
            <Switch
              value={isOnline}
              onValueChange={handleToggleOnline}
              trackColor={{ false: "#D1D5DB", true: "#C084FC" }}
              thumbColor={isOnline ? "#9333EA" : "#9CA3AF"}
              style={{ transform: [{ scaleX: 0.85 }, { scaleY: 0.85 }] }}
            />
          </View>

          <TouchableOpacity
            style={styles.riderVehicleBadge}
            onPress={() => navigate("/courier-info")}
            activeOpacity={0.8}
          >
            <Truck size={14} color="#9333EA" style={{ marginRight: 4 }} />
            <Text style={styles.riderVehicleText} numberOfLines={1}>
              {vehicleType || "Motorcycle"}{vehiclePlate ? ` • ${vehiclePlate}` : ""}
            </Text>
            <ChevronRight size={13} color="#9333EA" style={{ marginLeft: 2 }} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        style={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} colors={["#9333EA"]} />
        }
      >
        {/* Active Delivery Alert Banner (If Any) */}
        {activeDelivery && (
          <TouchableOpacity
            style={styles.activeDeliveryCard}
            onPress={() => navigate(`/courier-delivery/${activeDelivery.deliveryId}`)}
            activeOpacity={0.85}
          >
            <View style={styles.activeHeader}>
              <View style={styles.activeBadge}>
                <Navigation size={14} color="#FFFFFF" />
                <Text style={styles.activeBadgeText}>ACTIVE JOB IN PROGRESS</Text>
              </View>
              <Text style={styles.activeStatus}>{activeDelivery.status}</Text>
            </View>

            <View style={styles.activeBody}>
              <Text style={styles.activeProductTitle} numberOfLines={1}>
                {activeDelivery.product?.title || "Rental Package"}
              </Text>
              <View style={styles.activeRouteRow}>
                <MapPin size={14} color="#FFFFFF" />
                <Text style={styles.activeRouteText} numberOfLines={1}>
                  To: {activeDelivery.dropoffAddress || "Renter address"}
                </Text>
              </View>
            </View>

            <View style={styles.resumeBtn}>
              <Text style={styles.resumeBtnText}>Resume Delivery Screen</Text>
              <ChevronRight size={16} color="#9333EA" />
            </View>
          </TouchableOpacity>
        )}

        {/* Live Mini-Map Preview */}
        <View style={styles.mapContainer}>
          <View style={styles.mapHeader}>
            <View style={styles.mapTitleRow}>
              <MapPin size={16} color="#9333EA" />
              <Text style={styles.mapTitle} numberOfLines={1}>Nearby Delivery Radar ({userCity || "Rawalpindi"})</Text>
            </View>
            <TouchableOpacity style={styles.gpsSyncBtn} onPress={handleRecalibrateGps} activeOpacity={0.8}>
              <Navigation size={12} color="#10B981" style={{ marginRight: 4 }} />
              <Text style={styles.gpsSyncText}>
                {isGpsActive && courierLat != null && courierLng != null
                  ? `Live GPS (${Number(courierLat).toFixed(2)}, ${Number(courierLng).toFixed(2)})`
                  : "Calibrate GPS"}
              </Text>
            </TouchableOpacity>
          </View>
          <View style={styles.webViewWrap}>
            <WebView
              ref={webViewRef}
              originWhitelist={["*"]}
              source={{ html: mapHtml }}
              style={styles.webView}
              scrollEnabled={false}
              geolocationEnabled={true}
              onMessage={handleWebViewMessage}
            />
          </View>
        </View>

        {/* Available Delivery Requests Section */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>
            Available Jobs ({availableDeliveries.length})
          </Text>
          <Text style={styles.sectionSubtitle}>Sorted by proximity to you</Text>
        </View>

        {isLoading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#9333EA" />
            <Text style={{ marginTop: 8, color: "#6B7280" }}>Finding nearby delivery requests...</Text>
          </View>
        ) : availableDeliveries.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Package size={48} color="#D1D5DB" />
            <Text style={styles.emptyTitle}>No Deliveries Available Right Now</Text>
            <Text style={styles.emptySubtext}>
              When renters choose "Doorstep Delivery" in {userCity || "your city"}, new orders will appear here automatically!
            </Text>
            <TouchableOpacity style={styles.emptyRefreshBtn} onPress={handleRefresh}>
              <Text style={styles.emptyRefreshText}>Check for New Jobs</Text>
            </TouchableOpacity>
          </View>
        ) : (
          availableDeliveries.map((item) => {
            const isAccepting = acceptingId === item.deliveryId;
            return (
              <View key={item.deliveryId} style={styles.jobCard}>
                {/* Header: Product & Earnings */}
                <View style={styles.jobCardHeader}>
                  <View style={styles.productThumbBox}>
                    {item.product?.primaryImage ? (
                      <Image
                        source={{
                          uri: item.product.primaryImage.startsWith("/")
                            ? IMAGE_BASE_URL + item.product.primaryImage
                            : item.product.primaryImage,
                        }}
                        style={styles.productThumb}
                      />
                    ) : (
                      <Package size={24} color="#9333EA" />
                    )}
                  </View>
                  <View style={styles.productInfo}>
                    <Text style={styles.jobProductTitle} numberOfLines={1}>
                      {item.product?.title || "Rental Item"}
                    </Text>
                    <Text style={styles.jobPickupDistance}>
                      📍 {item.distanceToPickupKm > 0 ? `${Number(item.distanceToPickupKm).toFixed(1)} km from you` : "Near you"}
                      {item.rentalStartDate ? ` • 📅 ${item.rentalStartDate}` : ""}
                    </Text>
                    {item.isScheduledFuture && (
                      <Text style={{ fontSize: 10, fontWeight: "700", color: "#B45309", marginTop: 2 }}>
                        Advance Booking (Accept now, confirm on {item.rentalStartDate})
                      </Text>
                    )}
                  </View>
                  <View style={styles.feeBadge}>
                    <Text style={styles.feeLabel}>Earn</Text>
                    <Text style={styles.feeAmount}>Rs. {item.deliveryFee}</Text>
                  </View>
                </View>

                {/* Pickup & Dropoff Route Details */}
                <View style={styles.routeContainer}>
                  <View style={styles.routeStep}>
                    <View style={[styles.stepDot, { backgroundColor: "#9333EA" }]} />
                    <View style={styles.stepInfo}>
                      <Text style={styles.stepLabel}>PICKUP FROM OWNER</Text>
                      <Text style={styles.stepName}>{item.owner?.username || "Owner"}</Text>
                      <Text style={styles.stepAddress} numberOfLines={1}>
                        {item.pickupAddress || `${item.owner?.city || userCity}, Pakistan`}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.routeLine} />

                  <View style={styles.routeStep}>
                    <View style={[styles.stepDot, { backgroundColor: "#10B981" }]} />
                    <View style={styles.stepInfo}>
                      <Text style={styles.stepLabel}>
                        {item.bookedForOther ? "DELIVER TO FAMILY / RECIPIENT" : "DELIVER TO RENTER"}
                      </Text>
                      <Text style={styles.stepName}>
                        {item.bookedForOther && item.recipientName
                          ? `${item.recipientName}${item.recipientPhone ? ` (${item.recipientPhone})` : ""}`
                          : (item.renter?.username || "Renter")}
                      </Text>
                      <Text style={styles.stepAddress} numberOfLines={1}>
                        {item.dropoffAddress || `${item.renter?.city || userCity}, Pakistan`}
                      </Text>
                    </View>
                  </View>
                </View>

                {/* Dispute Protection Pill */}
                <View style={styles.disputePill}>
                  <ShieldCheck size={14} color="#7C3AED" />
                  <Text style={styles.disputeText}>
                    3-Point condition inspection required before pickup
                  </Text>
                </View>

                {/* Accept & Decline Buttons */}
                <View style={{ flexDirection: "row", gap: 8, marginTop: 14, alignItems: "stretch" }}>
                  <TouchableOpacity
                    style={{
                      backgroundColor: "#FEF2F2",
                      borderWidth: 1,
                      borderColor: "#FECACA",
                      borderRadius: 14,
                      paddingHorizontal: 14,
                      paddingVertical: 13,
                      justifyContent: "center",
                      alignItems: "center",
                      flexDirection: "row",
                    }}
                    onPress={() => handleDeclineDelivery(item.deliveryId)}
                    disabled={isAccepting}
                  >
                    <XCircle size={16} color="#DC2626" style={{ marginRight: 4 }} />
                    <Text style={{ color: "#DC2626", fontWeight: "700", fontSize: 13 }}>Decline</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.acceptBtn, { flex: 1 }, isAccepting && styles.acceptBtnDisabled]}
                    onPress={() => handleAcceptDelivery(item.deliveryId)}
                    disabled={isAccepting}
                  >
                    {isAccepting ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <>
                        <Text style={styles.acceptBtnText} numberOfLines={1}>Accept (Rs. {item.deliveryFee})</Text>
                        <ArrowRight size={18} color="#FFFFFF" style={{ marginLeft: 6 }} />
                      </>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            );
          })
        )}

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
  header: {
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: "#F3F4F6",
  },
  headerTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  riderProfileRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginRight: 8,
  },
  riderAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#9333EA",
    justifyContent: "center",
    alignItems: "center",
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  riderName: {
    fontSize: 15,
    fontWeight: "700",
    color: "#111827",
    flexShrink: 1,
  },
  roleBadge: {
    backgroundColor: "#F3E8FF",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  roleBadgeText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#9333EA",
  },
  vehicleRow: {
    marginTop: 2,
  },
  vehicleText: {
    fontSize: 12,
    color: "#6B7280",
    fontWeight: "500",
  },
  headerRightActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  vehicleInfoBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F3E8FF",
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E9D5FF",
  },
  vehicleInfoBtnText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#9333EA",
  },
  logoutBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#FEE2E2",
    justifyContent: "center",
    alignItems: "center",
  },
  gpsSyncBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#ECFDF5",
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#A7F3D0",
  },
  gpsSyncText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#065F46",
  },
  statusBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#F3F4F6",
    gap: 8,
  },
  statusToggleContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexShrink: 0,
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  dotOnline: {
    backgroundColor: "#10B981",
  },
  dotOffline: {
    backgroundColor: "#9CA3AF",
  },
  statusLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: "#374151",
  },
  riderVehicleBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F3E8FF",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
    flexShrink: 1,
  },
  riderVehicleText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#9333EA",
    flexShrink: 1,
  },
  content: {
    flex: 1,
    paddingHorizontal: 16,
  },
  activeDeliveryCard: {
    backgroundColor: "#9333EA",
    borderRadius: 18,
    padding: 16,
    marginTop: 16,
    shadowColor: "#9333EA",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  activeHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  activeBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.2)",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    gap: 4,
  },
  activeBadgeText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "700",
  },
  activeStatus: {
    color: "#F3E8FF",
    fontSize: 12,
    fontWeight: "600",
  },
  activeBody: {
    marginTop: 12,
  },
  activeProductTitle: {
    color: "#FFFFFF",
    fontSize: 17,
    fontWeight: "bold",
  },
  activeRouteRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 6,
    gap: 4,
  },
  activeRouteText: {
    color: "#E9D5FF",
    fontSize: 13,
    flex: 1,
  },
  resumeBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    paddingVertical: 10,
    marginTop: 14,
    gap: 4,
  },
  resumeBtnText: {
    color: "#9333EA",
    fontSize: 14,
    fontWeight: "700",
  },
  mapContainer: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    overflow: "hidden",
    marginTop: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  mapHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: "#FAFAFA",
    borderBottomWidth: 1,
    borderBottomColor: "#F3F4F6",
  },
  mapTitleRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginRight: 8,
  },
  mapTitle: {
    fontSize: 13,
    fontWeight: "600",
    color: "#374151",
    flexShrink: 1,
  },
  refreshMapBtn: {
    padding: 4,
  },
  webViewWrap: {
    height: 180,
    width: "100%",
  },
  webView: {
    flex: 1,
  },
  sectionHeader: {
    marginTop: 20,
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#111827",
  },
  sectionSubtitle: {
    fontSize: 12,
    color: "#6B7280",
    marginTop: 2,
  },
  loadingContainer: {
    paddingVertical: 40,
    alignItems: "center",
  },
  emptyContainer: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 30,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    marginTop: 6,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#374151",
    marginTop: 12,
  },
  emptySubtext: {
    fontSize: 13,
    color: "#6B7280",
    textAlign: "center",
    marginTop: 6,
    lineHeight: 18,
  },
  emptyRefreshBtn: {
    marginTop: 16,
    backgroundColor: "#F3E8FF",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
  },
  emptyRefreshText: {
    color: "#9333EA",
    fontWeight: "700",
    fontSize: 13,
  },
  jobCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  jobCardHeader: {
    flexDirection: "row",
    alignItems: "center",
  },
  productThumbBox: {
    width: 48,
    height: 48,
    borderRadius: 10,
    backgroundColor: "#F3E8FF",
    justifyContent: "center",
    alignItems: "center",
    overflow: "hidden",
  },
  productThumb: {
    width: 48,
    height: 48,
    borderRadius: 10,
  },
  productInfo: {
    flex: 1,
    marginLeft: 12,
    marginRight: 8,
  },
  jobProductTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#111827",
  },
  jobPickupDistance: {
    fontSize: 12,
    color: "#9333EA",
    fontWeight: "600",
    marginTop: 2,
  },
  feeBadge: {
    backgroundColor: "#DCFCE7",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    alignItems: "center",
  },
  feeLabel: {
    fontSize: 10,
    color: "#15803D",
    fontWeight: "600",
  },
  feeAmount: {
    fontSize: 15,
    fontWeight: "800",
    color: "#15803D",
  },
  routeContainer: {
    marginTop: 14,
    paddingLeft: 6,
  },
  routeStep: {
    flexDirection: "row",
    alignItems: "flex-start",
  },
  stepDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginTop: 4,
  },
  stepInfo: {
    marginLeft: 10,
    flex: 1,
  },
  stepLabel: {
    fontSize: 10,
    fontWeight: "700",
    color: "#9CA3AF",
  },
  stepName: {
    fontSize: 13,
    fontWeight: "600",
    color: "#1F2937",
    marginTop: 1,
  },
  stepAddress: {
    fontSize: 12,
    color: "#6B7280",
    marginTop: 1,
  },
  routeLine: {
    width: 2,
    height: 20,
    backgroundColor: "#E5E7EB",
    marginLeft: 4,
    marginVertical: 2,
  },
  disputePill: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F3E8FF",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginTop: 12,
    gap: 6,
  },
  disputeText: {
    fontSize: 11,
    color: "#7C3AED",
    fontWeight: "600",
    flex: 1,
  },
  acceptBtn: {
    backgroundColor: "#9333EA",
    borderRadius: 14,
    paddingVertical: 13,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  acceptBtnDisabled: {
    opacity: 0.6,
  },
  acceptBtnText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
});
