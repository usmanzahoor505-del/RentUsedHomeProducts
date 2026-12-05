import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Alert,
  Switch,
  RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigate } from "react-router";
import {
  MapPin,
  Navigation,
  Package,
  LogOut,
  RefreshCw,
  ChevronRight,
  Bell,
  Wrench,
  Calendar,
  ArrowUp,
  CheckCircle2,
} from "lucide-react-native";
import { WebView } from "react-native-webview";
import { useUser } from "../context/UserContext";
import api from "../utils/api";
import { getCityCoords, fetchUserCurrentLocation } from "../utils/locationUtils";

export default function CourierHomeScreen() {
  const navigate = useNavigate();
  const {
    userId,
    userName,
    userCity,
    vehicleType,
    vehiclePlate,
    courierLat: contextLat,
    setCourierLat: setContextLat,
    courierLng: contextLng,
    setCourierLng: setContextLng,
    isOnline,
    setIsOnline,
    logout,
  } = useUser();

  const cityCoords = getCityCoords(userCity);
  const [courierLat, setCourierLat] = useState(contextLat || cityCoords.latitude);
  const [courierLng, setCourierLng] = useState(contextLng || cityCoords.longitude);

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
      const courierParam = userId ? `courierId=${userId}&` : "";
      const resAvail = await api.get(
        `/deliveries/available?${courierParam}lat=${activeLat}&lng=${activeLng}&city=${encodeURIComponent(userCity || "Rawalpindi")}`
      );
      setAvailableDeliveries(resAvail.data || []);

      if (userId) {
        const resActive = await api.get(`/deliveries/active/${userId}`);
        const act = resActive.data?.hasActive ? (resActive.data.delivery || resActive.data) : null;
        setActiveDelivery(act);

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
    fetchCourierData(courierLat, courierLng, false);
  };

  const handleWebViewMessage = async (event) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === "LIVE_COURIER_GPS" && data.lat && data.lng) {
        const lat = parseFloat(data.lat);
        const lng = parseFloat(data.lng);
        setCourierLat(lat);
        setCourierLng(lng);
        if (setContextLat) setContextLat(lat);
        if (setContextLng) setContextLng(lng);

        if (userId) {
          await api.put(`/users/${userId}/location`, { latitude: lat, longitude: lng }).catch(() => {});
        }
        fetchCourierData(lat, lng, false);
      }
    } catch (err) {}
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
        "Delivery Accepted",
        res.data?.message || "You have been assigned to this delivery.",
        [
          {
            text: "Open Delivery",
            onPress: () => navigate(`/courier-delivery/${deliveryId}`),
          },
        ]
      );
      fetchCourierData(courierLat, courierLng, false);
    } catch (error) {
      const msg = error.response?.data?.message || "Failed to accept delivery.";
      Alert.alert("Notice", msg);
      fetchCourierData(courierLat, courierLng, false);
    } finally {
      setAcceptingId(null);
    }
  };

  const handleDeclineDelivery = (deliveryId) => {
    Alert.alert(
      "Decline Job?",
      "Remove this delivery request from your list? Other couriers can still accept it.",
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
          logout();
          navigate("/login", { replace: true });
        },
      },
    ]);
  };

  const isDateAdvance = (dateStr, isScheduledFlag) => {
    if (isScheduledFlag) return true;
    if (!dateStr) return false;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const d = new Date(dateStr + "T00:00:00");
    return d > today;
  };

  const escJs = (s) =>
    String(s || "")
      .replace(/\\/g, "\\\\")
      .replace(/"/g, '\\"')
      .replace(/'/g, "\\'")
      .replace(/\n/g, " ");

  // Radar map showing Green Rider Pin + Purple Pickup Pins + Orange Dropoff Pins
  const mapHtml = useMemo(() => {
    const boundsPoints = [`[${courierLat}, ${courierLng}]`];
    const markers = availableDeliveries
      .map((d) => {
        const parts = [];
        if (d.pickupLatitude && d.pickupLongitude) {
          boundsPoints.push(`[${d.pickupLatitude}, ${d.pickupLongitude}]`);
          parts.push(`
            L.marker([${d.pickupLatitude}, ${d.pickupLongitude}], {
              icon: L.divIcon({
                className: 'pickup-pin',
                html: '<div style="background:#9333EA;color:#fff;width:32px;height:32px;border-radius:16px;display:flex;align-items:center;justify-content:center;border:2.5px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.3);font-size:14px;">🏠</div>',
                iconSize: [32, 32],
                iconAnchor: [16, 16]
              })
            }).addTo(map).bindPopup("<b>Pickup: ${escJs(d.product?.title || "Item")}</b><br>${escJs(d.pickupAddress)}");
          `);
        }
        if (d.dropoffLatitude && d.dropoffLongitude) {
          boundsPoints.push(`[${d.dropoffLatitude}, ${d.dropoffLongitude}]`);
          parts.push(`
            L.marker([${d.dropoffLatitude}, ${d.dropoffLongitude}], {
              icon: L.divIcon({
                className: 'dropoff-pin',
                html: '<div style="background:#F97316;color:#fff;width:32px;height:32px;border-radius:16px;display:flex;align-items:center;justify-content:center;border:2.5px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.3);font-size:14px;">📍</div>',
                iconSize: [32, 32],
                iconAnchor: [16, 16]
              })
            }).addTo(map).bindPopup("<b>Dropoff: ${escJs(d.bookedForOther && d.recipientName ? d.recipientName : d.renter?.username || "Renter")}</b><br>${escJs(d.dropoffAddress)}");
          `);
        }
        return parts.join("\n");
      })
      .join("\n");

    const fitBoundsJs =
      boundsPoints.length > 1
        ? `map.fitBounds([${boundsPoints.join(",")}], { padding: [32, 32], maxZoom: 14 });`
        : "";

    return `
      <!DOCTYPE html>
      <html>
        <head>
          <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
          <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
          <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
          <style>
            body { margin: 0; padding: 0; }
            #map { width: 100vw; height: 100vh; }
            .rider-wrap { display:flex; flex-direction:column; align-items:center; }
            .rider-dot { background:#22C55E; color:#fff; width:36px; height:36px; border-radius:18px; display:flex; align-items:center; justify-content:center; font-size:18px; border:3px solid #fff; box-shadow:0 3px 8px rgba(0,0,0,0.35); }
            .rider-lbl { margin-top:2px; background:rgba(255,255,255,0.92); color:#111827; font-size:10px; font-weight:700; padding:1px 6px; border-radius:8px; white-space:nowrap; box-shadow:0 1px 3px rgba(0,0,0,0.18); }
          </style>
        </head>
        <body>
          <div id="map"></div>
          <script>
            var map = L.map('map', { zoomControl: false, attributionControl: false }).setView([${courierLat}, ${courierLng}], 13);
            L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(map);

            var riderIcon = L.divIcon({
              className: 'rider-icon',
              html: '<div class="rider-wrap"><div class="rider-dot">🚲</div><div class="rider-lbl">You (Courier)</div></div>',
              iconSize: [90, 56],
              iconAnchor: [45, 18]
            });
            L.marker([${courierLat}, ${courierLng}], { icon: riderIcon, zIndexOffset: 1000 }).addTo(map);

            ${markers}
            ${fitBoundsJs}

            if (navigator.geolocation) {
              navigator.geolocation.getCurrentPosition(function(pos) {
                window.ReactNativeWebView.postMessage(JSON.stringify({
                  type: 'LIVE_COURIER_GPS',
                  lat: pos.coords.latitude,
                  lng: pos.coords.longitude
                }));
              }, function() {}, { enableHighAccuracy: true, timeout: 5000 });
            }
          </script>
        </body>
      </html>
    `;
  }, [courierLat, courierLng, availableDeliveries]);

  return (
    <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
      {/* iOS-Style Clean Header */}
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <View style={styles.profileCol}>
            <Text style={styles.partnerLabel}>Courier Partner</Text>
            <Text style={styles.riderName} numberOfLines={1}>
              {userName || "Rider"}
            </Text>
            <Text style={styles.vehicleSub} numberOfLines={1}>
              {vehicleType || "Motorcycle"}{vehiclePlate ? ` • ${vehiclePlate}` : ""}
            </Text>
          </View>

          <View style={styles.headerActions}>
            <TouchableOpacity
              style={[styles.circleIconBtn, { backgroundColor: "#F3E8FF" }]}
              onPress={() => navigate("/notifications")}
              activeOpacity={0.8}
            >
              <Bell size={19} color="#9333EA" fill="#9333EA" />
              {unreadNotifCount > 0 && (
                <View style={styles.notifBadge}>
                  <Text style={styles.notifBadgeText}>
                    {unreadNotifCount > 9 ? "9+" : unreadNotifCount}
                  </Text>
                </View>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.circleIconBtn, { backgroundColor: "#EEF2FF" }]}
              onPress={() => navigate("/courier-info")}
              activeOpacity={0.8}
            >
              <Wrench size={18} color="#4F46E5" />
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.circleIconBtn, { backgroundColor: "#FEE2E2" }]}
              onPress={handleLogout}
              activeOpacity={0.8}
            >
              <LogOut size={18} color="#EF4444" />
            </TouchableOpacity>
          </View>
        </View>

        {/* Full-Width Online Pill Bar */}
        <View style={[styles.onlineBanner, !isOnline && styles.offlineBanner]}>
          <View style={styles.onlineLeft}>
            <View style={[styles.statusDot, isOnline ? styles.dotOnline : styles.dotOffline]} />
            <Text style={[styles.onlineText, !isOnline && styles.offlineText]}>
              {isOnline ? "ONLINE — Receiving Live Delivery Requests" : "OFFLINE — Not Receiving Requests"}
            </Text>
          </View>
          <Switch
            value={isOnline}
            onValueChange={handleToggleOnline}
            trackColor={{ false: "#D1D5DB", true: "#22C55E" }}
            thumbColor="#FFFFFF"
          />
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} colors={["#9333EA"]} />
        }
      >
        {/* Radar Map with Green Courier Pin, Purple Pickup Pin & Orange Dropoff Pin */}
        <View style={styles.mapWrap}>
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

        <View style={styles.bodyPad}>
          {/* Active Delivery Banner (if courier already accepted a job) */}
          {activeDelivery && (
            <TouchableOpacity
              style={styles.activeDeliveryCard}
              onPress={() => navigate(`/courier-delivery/${activeDelivery.deliveryId}`)}
              activeOpacity={0.85}
            >
              <View style={styles.activeHeader}>
                <View style={styles.activeBadge}>
                  <Navigation size={13} color="#FFFFFF" />
                  <Text style={styles.activeBadgeText}>ACTIVE DELIVERY</Text>
                </View>
                <Text style={styles.activeStatus}>{activeDelivery.status}</Text>
              </View>
              <Text style={styles.activeProductTitle} numberOfLines={1}>
                {activeDelivery.product?.title || "Rental Package"}
              </Text>
              <View style={styles.activeRouteRow}>
                <MapPin size={14} color="#FFFFFF" />
                <Text style={styles.activeRouteText} numberOfLines={1}>
                  To: {activeDelivery.dropoffAddress || "Renter address"}
                </Text>
              </View>
              <View style={styles.resumeBtn}>
                <Text style={styles.resumeBtnText}>Open Delivery Screen</Text>
                <ChevronRight size={16} color="#9333EA" />
              </View>
            </TouchableOpacity>
          )}

          {/* Available Delivery Jobs Header */}
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>
              Available Delivery Jobs ({availableDeliveries.length})
            </Text>
            <TouchableOpacity style={styles.refreshBtn} onPress={handleRefresh} activeOpacity={0.7}>
              <RefreshCw size={15} color="#9333EA" />
              <Text style={styles.refreshBtnText}>Refresh</Text>
            </TouchableOpacity>
          </View>

          {isLoading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color="#9333EA" />
              <Text style={styles.loadingText}>Finding delivery jobs...</Text>
            </View>
          ) : availableDeliveries.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Package size={44} color="#D1D5DB" />
              <Text style={styles.emptyTitle}>No Delivery Jobs Available</Text>
              <Text style={styles.emptySubtext}>
                New delivery requests in {userCity || "your city"} will appear here automatically.
              </Text>
            </View>
          ) : (
            availableDeliveries.map((item) => {
              const isAccepting = acceptingId === item.deliveryId;
              const isAdvance = isDateAdvance(item.rentalStartDate, item.isScheduledFuture);
              const dateTag = isAdvance ? "Advance" : "Today";
              const dropoffRecipient =
                item.bookedForOther && item.recipientName
                  ? `${item.recipientName}${item.recipientPhone ? ` • ${item.recipientPhone}` : ""}`
                  : item.renter?.username || "Renter";

              return (
                <View key={item.deliveryId} style={styles.jobCard}>
                  {/* Top Header: Title, Scheduled Date, Trip Distance + Fee Pill */}
                  <View style={styles.jobTopRow}>
                    <View style={styles.jobTitleCol}>
                      <Text style={styles.jobProductTitle}>
                        {item.product?.title || "Rental Item"}
                      </Text>

                      <View style={styles.dateRow}>
                        <Calendar size={14} color="#D97706" style={{ marginRight: 5 }} />
                        <Text style={styles.deliveryDateText}>
                          Delivery Date: {item.rentalStartDate || "Today"} ({dateTag})
                        </Text>
                      </View>

                      <Text style={styles.distanceMeta}>
                        Trip: {Number(item.tripDistanceKm ?? 0).toFixed(1)} km • Pickup{" "}
                        {Number(item.distanceToPickupKm ?? 0).toFixed(1)} km away
                      </Text>
                    </View>

                    <View style={styles.feePill}>
                      <Text style={styles.feePillText}>
                        Rs. {Math.round(Number(item.deliveryFee || 0))}
                      </Text>
                    </View>
                  </View>

                  {/* Highlighted PICKUP FROM Box (Purple) */}
                  <View style={styles.pickupBox}>
                    <View style={styles.pickupCircle}>
                      <ArrowUp size={13} color="#FFFFFF" strokeWidth={2.5} />
                    </View>
                    <View style={styles.addressCol}>
                      <Text style={styles.pickupLabel}>
                        PICKUP FROM ({item.owner?.username || "Owner"})
                      </Text>
                      <Text style={styles.addressText}>
                        {item.pickupAddress || `${item.owner?.city || userCity || "Pakistan"}`}
                      </Text>
                    </View>
                  </View>

                  {/* Highlighted DROP OFF TO Box (Orange) */}
                  <View style={styles.dropoffBox}>
                    <View style={styles.dropoffCircle}>
                      <MapPin size={13} color="#FFFFFF" strokeWidth={2.5} />
                    </View>
                    <View style={styles.addressCol}>
                      <Text style={styles.dropoffLabel}>
                        DROP OFF TO ({dropoffRecipient})
                      </Text>
                      <Text style={styles.addressText}>
                        {item.dropoffAddress || `${item.renter?.city || userCity || "Pakistan"}`}
                      </Text>
                    </View>
                  </View>

                  {/* Equal-Width Decline & Accept Job Buttons */}
                  <View style={styles.actionsRow}>
                    <TouchableOpacity
                      style={styles.declineBtn}
                      onPress={() => handleDeclineDelivery(item.deliveryId)}
                      disabled={isAccepting}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.declineBtnText}>Decline</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.acceptBtn, isAccepting && styles.btnDisabled]}
                      onPress={() => handleAcceptDelivery(item.deliveryId)}
                      disabled={isAccepting}
                      activeOpacity={0.85}
                    >
                      {isAccepting ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <>
                          <CheckCircle2 size={17} color="#FFFFFF" style={{ marginRight: 6 }} />
                          <Text style={styles.acceptBtnText}>Accept Job</Text>
                        </>
                      )}
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F5F6FA",
  },
  header: {
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F3F5",
  },
  headerTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  profileCol: {
    flex: 1,
    marginRight: 10,
  },
  partnerLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: "#9333EA",
    marginBottom: 2,
  },
  riderName: {
    fontSize: 22,
    fontWeight: "800",
    color: "#111827",
  },
  vehicleSub: {
    fontSize: 13,
    fontWeight: "500",
    color: "#6B7280",
    marginTop: 2,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  circleIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: "center",
    alignItems: "center",
    position: "relative",
  },
  notifBadge: {
    position: "absolute",
    top: -2,
    right: -2,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: "#EF4444",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 4,
  },
  notifBadgeText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "800",
  },
  onlineBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#ECFDF5",
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginTop: 14,
    gap: 10,
  },
  offlineBanner: {
    backgroundColor: "#F3F4F6",
  },
  onlineLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  dotOnline: {
    backgroundColor: "#16A34A",
  },
  dotOffline: {
    backgroundColor: "#9CA3AF",
  },
  onlineText: {
    flex: 1,
    fontSize: 13,
    fontWeight: "700",
    color: "#16A34A",
    lineHeight: 18,
  },
  offlineText: {
    color: "#6B7280",
  },
  scroll: {
    flex: 1,
  },
  mapWrap: {
    height: 205,
    width: "100%",
    backgroundColor: "#E5E7EB",
    overflow: "hidden",
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
  },
  webView: {
    flex: 1,
  },
  bodyPad: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 32,
  },
  activeDeliveryCard: {
    backgroundColor: "#9333EA",
    borderRadius: 20,
    padding: 16,
    marginBottom: 16,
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
    backgroundColor: "rgba(255,255,255,0.22)",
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
    fontWeight: "700",
  },
  activeProductTitle: {
    color: "#FFFFFF",
    fontSize: 17,
    fontWeight: "800",
    marginTop: 10,
  },
  activeRouteRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 6,
    gap: 5,
  },
  activeRouteText: {
    color: "#F3E8FF",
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
    marginTop: 12,
    gap: 4,
  },
  resumeBtnText: {
    color: "#9333EA",
    fontSize: 14,
    fontWeight: "700",
  },
  sectionHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  sectionTitle: {
    flex: 1,
    fontSize: 17,
    fontWeight: "800",
    color: "#111827",
    marginRight: 8,
  },
  refreshBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingVertical: 4,
    paddingHorizontal: 6,
  },
  refreshBtnText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#9333EA",
  },
  loadingContainer: {
    paddingVertical: 40,
    alignItems: "center",
  },
  loadingText: {
    marginTop: 8,
    color: "#6B7280",
    fontSize: 13,
  },
  emptyContainer: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 28,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#EFEFEF",
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#374151",
    marginTop: 10,
  },
  emptySubtext: {
    fontSize: 13,
    color: "#6B7280",
    textAlign: "center",
    marginTop: 6,
    lineHeight: 18,
  },
  jobCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 16,
    marginBottom: 14,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 3,
  },
  jobTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  jobTitleCol: {
    flex: 1,
    marginRight: 10,
  },
  jobProductTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: "#111827",
  },
  dateRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 6,
  },
  deliveryDateText: {
    flex: 1,
    fontSize: 13,
    fontWeight: "700",
    color: "#D97706",
  },
  distanceMeta: {
    fontSize: 12,
    fontWeight: "500",
    color: "#6B7280",
    marginTop: 5,
  },
  feePill: {
    backgroundColor: "#E8F8EE",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  feePillText: {
    fontSize: 16,
    fontWeight: "800",
    color: "#16A34A",
  },
  pickupBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: "#FAF0FF",
    borderRadius: 14,
    padding: 12,
    marginTop: 14,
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
  dropoffBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: "#FFF5EB",
    borderRadius: 14,
    padding: 12,
    marginTop: 10,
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
  addressCol: {
    flex: 1,
    marginLeft: 10,
  },
  pickupLabel: {
    fontSize: 12,
    fontWeight: "800",
    color: "#9333EA",
  },
  dropoffLabel: {
    fontSize: 12,
    fontWeight: "800",
    color: "#EA580C",
  },
  addressText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#111827",
    marginTop: 3,
    lineHeight: 20,
  },
  actionsRow: {
    flexDirection: "row",
    gap: 12,
    marginTop: 14,
  },
  declineBtn: {
    flex: 1,
    height: 46,
    borderRadius: 14,
    backgroundColor: "#FFF1F2",
    justifyContent: "center",
    alignItems: "center",
  },
  declineBtnText: {
    color: "#DC2626",
    fontSize: 15,
    fontWeight: "700",
  },
  acceptBtn: {
    flex: 1,
    height: 46,
    borderRadius: 14,
    backgroundColor: "#A855F7",
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 12,
  },
  acceptBtnText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
  btnDisabled: {
    opacity: 0.6,
  },
});
