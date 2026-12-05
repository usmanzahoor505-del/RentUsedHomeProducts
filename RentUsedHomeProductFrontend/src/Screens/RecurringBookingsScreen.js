import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  Image,
  StyleSheet,
  ActivityIndicator,
  Alert,
  RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigate } from "react-router";
import {
  ArrowLeft,
  Repeat,
  Sparkles,
  Calendar,
  Play,
  Pause,
  XCircle,
  SkipForward,
  Star,
  CheckCircle,
  Clock,
  ChevronRight,
  Package,
  Users,
} from "lucide-react-native";
import axios from "axios";
import { API_URL, IMAGE_BASE_URL } from "../utils/api";
import { useUser } from "../context/UserContext";

const FREQ_SWITCH_OPTIONS = [
  { value: "SameDay", label: "Same Day" },
  { value: "Daily", label: "Daily" },
  { value: "Weekly", label: "Weekly" },
  { value: "Monthly", label: "Monthly" },
];

export default function RecurringBookingsScreen() {
  const navigate = useNavigate();
  const { userId, isLoggedIn } = useUser();
  const [schedules, setSchedules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    if (!isLoggedIn || !userId) {
      Alert.alert("Login Required", "Please log in to view recurring bookings.");
      navigate("/login");
      return;
    }
    fetchSchedules();
  }, [userId, isLoggedIn]);

  const fetchSchedules = async () => {
    try {
      const res = await axios.get(`${API_URL}/recurring/my/${userId}`);
      setSchedules(res.data || []);
    } catch (error) {
      console.error("Failed to fetch recurring schedules:", error);
      Alert.alert("Error", "Could not load recurring schedules.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const handleChangeFrequency = async (schedule, newFreq) => {
    if ((schedule.frequency || "").toLowerCase() === newFreq.toLowerCase()) return;
    try {
      setBusyId(schedule.recurringId);
      const res = await axios.put(`${API_URL}/recurring/frequency/${schedule.recurringId}`, {
        frequency: newFreq,
      });
      Alert.alert("Frequency Updated", res.data?.message || `Frequency changed to ${newFreq}.`);
      fetchSchedules();
    } catch (error) {
      Alert.alert("Error", error.response?.data?.message || "Could not update frequency.");
    } finally {
      setBusyId(null);
    }
  };

  const handleTriggerNext = async (schedule) => {
    try {
      setBusyId(schedule.recurringId);
      const res = await axios.post(`${API_URL}/recurring/trigger-next/${schedule.recurringId}`);
      const occ = res.data?.occurrence;
      if (occ?.booked) {
        Alert.alert(
          occ.switchedWholeBundleToSameOwner || occ.usedFallback
            ? "Similar Product Booked!"
            : "Recurring Request Sent!",
          occ.message
        );
      } else {
        Alert.alert("Not Available", occ?.message || "No item available for this occurrence.");
      }
      fetchSchedules();
    } catch (error) {
      Alert.alert("Notice", error.response?.data?.message || "Could not process next occurrence.");
    } finally {
      setBusyId(null);
    }
  };

  const handleSkipNext = (schedule) => {
    Alert.alert(
      "Skip Next Occurrence?",
      `Skip the upcoming booking on ${schedule.nextOccurrenceDate}${schedule.scheduledTime ? ` (${schedule.scheduledTime})` : ""} and keep future bookings running?`,
      [
        { text: "Back", style: "cancel" },
        {
          text: `Skip ${schedule.nextOccurrenceDate}`,
          onPress: async () => {
            try {
              setBusyId(schedule.recurringId);
              const res = await axios.post(`${API_URL}/recurring/skip-next/${schedule.recurringId}`);
              Alert.alert("Occurrence Skipped", res.data?.message || "Skipped next occurrence.");
              fetchSchedules();
            } catch (error) {
              Alert.alert("Error", error.response?.data?.message || "Failed to skip occurrence.");
            } finally {
              setBusyId(null);
            }
          },
        },
      ]
    );
  };

  const handleChangeStatus = (schedule, newStatus) => {
    const title = newStatus === "Cancelled" ? "Turn Off / Stop Recurring" : `${newStatus} Schedule`;
    const msg =
      newStatus === "Cancelled"
        ? "Stop all future automatic bookings AND cancel any upcoming pending requests for this schedule?"
        : `Set this recurring schedule to ${newStatus}?`;

    Alert.alert(title, msg, [
      { text: "Back", style: "cancel" },
      {
        text: newStatus === "Cancelled" ? "Yes, Stop & Cancel" : "Confirm",
        style: newStatus === "Cancelled" ? "destructive" : "default",
        onPress: async () => {
          try {
            setBusyId(schedule.recurringId);
            if (newStatus === "Cancelled") {
              const res = await axios.put(`${API_URL}/recurring/cancel/${schedule.recurringId}`, {
                cancelUpcomingPending: true,
                reason: "Recurring event cancelled by user",
              });
              Alert.alert("Recurring Stopped", res.data?.message || "Recurring process stopped.");
            } else {
              await axios.put(`${API_URL}/recurring/status/${schedule.recurringId}`, { status: newStatus });
            }
            fetchSchedules();
          } catch (error) {
            Alert.alert("Error", error.response?.data?.message || "Failed to update status.");
          } finally {
            setBusyId(null);
          }
        },
      },
    ]);
  };

  const resolveImage = (raw) => {
    if (!raw) return "https://images.unsplash.com/photo-1555041469-a586c61ea9bc?auto=format&fit=crop&w=400&q=80";
    return raw.startsWith("/") ? IMAGE_BASE_URL + raw : raw;
  };

  const getStatusStyle = (status) => {
    switch ((status || "").toLowerCase()) {
      case "active":
        return { bg: "#DCFCE7", text: "#15803D" };
      case "paused":
        return { bg: "#FEF3C7", text: "#B45309" };
      case "completed":
        return { bg: "#EFF6FF", text: "#1D4ED8" };
      case "cancelled":
        return { bg: "#FEF2F2", text: "#DC2626" };
      default:
        return { bg: "#F3F4F6", text: "#4B5563" };
    }
  };

  const renderSchedule = ({ item }) => {
    const st = getStatusStyle(item.status);
    const isBusy = busyId === item.recurringId;
    const isActive = item.status === "Active";
    const isPaused = item.status === "Paused";
    const canTrigger = (isActive || isPaused) && item.completedOccurrences < item.totalOccurrences;

    return (
      <View style={styles.card}>
        {/* Header Row */}
        <View style={styles.cardTop}>
          <Image
            source={{ uri: resolveImage(item.originalProduct?.primaryImage) }}
            style={styles.thumb}
          />
          <View style={{ flex: 1, marginLeft: 12 }}>
            <View style={styles.titleRow}>
              <Text style={styles.productTitle} numberOfLines={1}>
                {item.isBundle && item.bundleName
                  ? item.bundleName
                  : item.originalProduct?.title || "Product"}
              </Text>
              <View style={[styles.statusBadge, { backgroundColor: st.bg }]}>
                <Text style={[styles.statusText, { color: st.text }]}>{item.status}</Text>
              </View>
            </View>

            <View style={styles.freqRow}>
              <Repeat size={13} color="#9333EA" style={{ marginRight: 5 }} />
              <Text style={styles.freqText} numberOfLines={2}>
                {item.frequencyLabel || `${item.frequency} • ${item.dayName}`} • {item.durationDays}{" "}
                {item.durationDays === 1 ? "day" : "days"}
              </Text>
            </View>

            <Text style={styles.metaText}>
              Progress: {item.completedOccurrences}/{item.totalOccurrences} booked • Next:{" "}
              <Text style={{ fontWeight: "700", color: "#111827" }}>
                {item.nextOccurrenceDate}
                {item.scheduledTime ? ` (${item.scheduledTime})` : ""}
              </Text>
            </Text>

            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
              {item.isBundle && (
                <View style={styles.bundlePill}>
                  <Package size={11} color="#1D4ED8" style={{ marginRight: 4 }} />
                  <Text style={styles.bundlePillText}>
                    {item.itemCount || item.bundleItems?.length}-Item Function Bundle
                  </Text>
                </View>
              )}

              {item.autoFallbackEnabled && (
                <View style={[styles.fallbackBadge, { marginTop: 0 }]}>
                  <Sparkles size={11} color="#6D28D9" style={{ marginRight: 4 }} />
                  <Text style={styles.fallbackBadgeText}>
                    {item.isBundle && item.preferSameOwnerBundle
                      ? "Same-Owner Whole-Bundle Switch ON"
                      : "Smart Fallback ON"}
                  </Text>
                </View>
              )}
            </View>
          </View>
        </View>

        {/* Bundled Items List */}
        {item.isBundle && item.bundleItems && item.bundleItems.length > 0 && (
          <View style={styles.bundleItemsBox}>
            <Text style={styles.bundleItemsHeading}>Function Bundle Items:</Text>
            <View style={styles.bundleChipsWrap}>
              {item.bundleItems.map((bi) => (
                <View key={bi.itemId || bi.productId} style={styles.bundleItemChip}>
                  <Text style={styles.bundleItemChipText} numberOfLines={1}>
                    • {bi.title} (Rs. {(bi.pricePerDay || 0).toLocaleString()}/day)
                  </Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Action Controls (Change Frequency + Book Next + Skip + Pause/Resume + Turn Off/Stop) */}
        {(isActive || isPaused) && (
          <View style={styles.controlsWrap}>
            <View style={styles.freqSwitchBar}>
              <Text style={styles.freqSwitchLabel}>Frequency:</Text>
              <View style={styles.freqSwitchRow}>
                {FREQ_SWITCH_OPTIONS.map((opt) => {
                  const isCurrent = (item.frequency || "").toLowerCase() === opt.value.toLowerCase();
                  return (
                    <TouchableOpacity
                      key={opt.value}
                      style={[styles.freqSwitchChip, isCurrent && styles.freqSwitchChipActive]}
                      onPress={() => handleChangeFrequency(item, opt.value)}
                      disabled={isBusy || isCurrent}
                    >
                      <Text
                        style={[
                          styles.freqSwitchChipText,
                          isCurrent && styles.freqSwitchChipTextActive,
                        ]}
                        numberOfLines={1}
                      >
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            <View style={styles.controlsRow}>
              {canTrigger && (
                <TouchableOpacity
                  style={styles.triggerBtn}
                  onPress={() => handleTriggerNext(item)}
                  disabled={isBusy}
                >
                  {isBusy ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <>
                      <Play size={13} color="#FFFFFF" style={{ marginRight: 5 }} />
                      <Text style={styles.triggerBtnText} numberOfLines={1}>Book Next</Text>
                    </>
                  )}
                </TouchableOpacity>
              )}

              {canTrigger && (
                <TouchableOpacity
                  style={styles.skipBtn}
                  onPress={() => handleSkipNext(item)}
                  disabled={isBusy}
                >
                  <SkipForward size={13} color="#6D28D9" style={{ marginRight: 4 }} />
                  <Text style={styles.skipBtnText} numberOfLines={1}>Skip</Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={styles.pauseBtn}
                onPress={() => handleChangeStatus(item, isActive ? "Paused" : "Active")}
                disabled={isBusy}
              >
                {isActive ? (
                  <Pause size={13} color="#B45309" style={{ marginRight: 4 }} />
                ) : (
                  <Play size={13} color="#15803D" style={{ marginRight: 4 }} />
                )}
                <Text style={[styles.pauseBtnText, { color: isActive ? "#B45309" : "#15803D" }]}>
                  {isActive ? "Pause" : "Resume"}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => handleChangeStatus(item, "Cancelled")}
                disabled={isBusy}
              >
                <XCircle size={13} color="#DC2626" style={{ marginRight: 3 }} />
                <Text style={styles.cancelBtnText}>Stop</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Generated Booking Occurrences */}
        <View style={styles.occSection}>
          <Text style={styles.occHeading}>
            Auto-Booked Occurrences ({item.occurrences?.length || 0})
          </Text>
          {(!item.occurrences || item.occurrences.length === 0) ? (
            <Text style={styles.noOccText}>No occurrences generated yet.</Text>
          ) : (
            item.occurrences.map((occ) => (
              <TouchableOpacity
                key={occ.rentalId}
                style={[
                  styles.occCard,
                  occ.isFallbackMatch && styles.occCardFallback,
                ]}
                onPress={() => navigate(`/rental-detail/${occ.rentalId}`)}
              >
                <View style={{ flex: 1, marginRight: 8 }}>
                  <View style={styles.occTopRow}>
                    <Calendar size={12} color="#6B7280" />
                    <Text style={styles.occDates}>
                      {occ.startDate === occ.endDate
                        ? occ.startDate
                        : `${occ.startDate} → ${occ.endDate}`}
                    </Text>
                    <View
                      style={[
                        styles.occTag,
                        occ.isFallbackMatch ? styles.occTagFallback : styles.occTagOrig,
                      ]}
                    >
                      <Text
                        style={[
                          styles.occTagText,
                          { color: occ.isFallbackMatch ? "#047857" : "#6D28D9" },
                        ]}
                      >
                        {occ.isFallbackMatch
                          ? (occ.fallbackReason && occ.fallbackReason.includes("Switched ENTIRE")
                              ? "✨ Whole Bundle → Same Owner"
                              : "✨ Smart Fallback")
                          : "Original Item"}
                      </Text>
                    </View>
                  </View>

                  <Text style={styles.occProduct} numberOfLines={1}>
                    {occ.productTitle}
                  </Text>
                  <Text style={styles.occOwner}>
                    Owner: {occ.ownerName} • ⭐ {(occ.productRating || 0).toFixed(1)} • Rs.{" "}
                    {occ.totalAmount?.toLocaleString()} ({occ.status})
                  </Text>

                  {occ.isFallbackMatch && occ.fallbackReason && (
                    <Text style={styles.fallbackReasonText}>{occ.fallbackReason}</Text>
                  )}
                </View>
                <ChevronRight size={16} color="#9CA3AF" />
              </TouchableOpacity>
            ))
          )}
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => navigate(-1)}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <ArrowLeft size={22} color="#111827" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Recurring Schedules</Text>
        <View style={styles.countBadge}>
          <Text style={styles.countBadgeText}>{schedules.length}</Text>
        </View>
      </View>

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color="#9333EA" />
          <Text style={styles.loadingText}>Loading recurring bookings...</Text>
        </View>
      ) : schedules.length === 0 ? (
        <View style={styles.emptyState}>
          <View style={styles.emptyIconCircle}>
            <Repeat size={42} color="#9333EA" />
          </View>
          <Text style={styles.emptyTitle}>No Recurring Bookings Yet</Text>
          <Text style={styles.emptyDesc}>
            Schedule Same Day, Daily, Weekly, or Monthly automatic rentals with Smart Auto-Fallback from any product booking page or completed rental.
          </Text>
          <TouchableOpacity style={styles.exploreBtn} onPress={() => navigate("/home")}>
            <Text style={styles.exploreBtnText}>Browse Products</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={schedules}
          keyExtractor={(item) => item.recurringId.toString()}
          renderItem={renderSchedule}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                fetchSchedules();
              }}
              colors={["#9333EA"]}
            />
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F9FAFB" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#F3F4F6",
  },
  backBtn: { padding: 6, marginRight: 8 },
  headerTitle: { fontSize: 18, fontWeight: "700", color: "#111827", flex: 1 },
  countBadge: {
    backgroundColor: "#F3E8FF",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  countBadgeText: { color: "#9333EA", fontWeight: "700", fontSize: 13 },
  centered: { flex: 1, justifyContent: "center", alignItems: "center" },
  loadingText: { marginTop: 10, color: "#6B7280", fontSize: 14 },
  listContent: { padding: 16, paddingBottom: 36 },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#F3F4F6",
    elevation: 3,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
  },
  cardTop: { flexDirection: "row", alignItems: "flex-start" },
  thumb: { width: 66, height: 66, borderRadius: 12, backgroundColor: "#E5E7EB" },
  titleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6 },
  productTitle: { fontSize: 15, fontWeight: "800", color: "#111827", flex: 1 },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  statusText: { fontSize: 11, fontWeight: "700" },
  freqRow: { flexDirection: "row", alignItems: "center", marginTop: 4 },
  freqText: { flex: 1, fontSize: 13, fontWeight: "700", color: "#7C3AED" },
  metaText: { fontSize: 12, color: "#6B7280", marginTop: 3 },
  fallbackBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F5F3FF",
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    marginTop: 6,
    maxWidth: "100%",
  },
  fallbackBadgeText: { fontSize: 11, fontWeight: "600", color: "#6D28D9", flexShrink: 1 },
  bundlePill: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#EFF6FF",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  bundlePillText: { fontSize: 11, fontWeight: "700", color: "#1D4ED8" },
  bundleItemsBox: {
    marginTop: 10,
    backgroundColor: "#F9FAFB",
    borderRadius: 10,
    padding: 8,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  bundleItemsHeading: { fontSize: 11, fontWeight: "700", color: "#4B5563", marginBottom: 4 },
  bundleChipsWrap: { gap: 3 },
  bundleItemChip: { paddingVertical: 1 },
  bundleItemChipText: { fontSize: 11, color: "#374151", fontWeight: "600" },
  controlsWrap: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#F3F4F6",
    gap: 10,
  },
  freqSwitchBar: {
    gap: 6,
  },
  freqSwitchLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: "#6B7280",
  },
  freqSwitchRow: {
    flexDirection: "row",
    gap: 6,
  },
  freqSwitchChip: {
    flex: 1,
    paddingVertical: 6,
    paddingHorizontal: 4,
    borderRadius: 8,
    backgroundColor: "#F3F4F6",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    alignItems: "center",
  },
  freqSwitchChipActive: {
    backgroundColor: "#F3E8FF",
    borderColor: "#9333EA",
  },
  freqSwitchChipText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#4B5563",
  },
  freqSwitchChipTextActive: {
    color: "#7C3AED",
  },
  controlsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  triggerBtn: {
    flex: 1.2,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#9333EA",
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderRadius: 10,
  },
  triggerBtnText: { color: "#FFFFFF", fontSize: 11, fontWeight: "700", flexShrink: 1 },
  skipBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F5F3FF",
    borderWidth: 1,
    borderColor: "#DDD6FE",
    paddingHorizontal: 9,
    paddingVertical: 9,
    borderRadius: 10,
  },
  skipBtnText: { fontSize: 11, fontWeight: "700", color: "#6D28D9" },
  pauseBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFBEB",
    borderWidth: 1,
    borderColor: "#FDE68A",
    paddingHorizontal: 9,
    paddingVertical: 9,
    borderRadius: 10,
  },
  pauseBtnText: { fontSize: 11, fontWeight: "700" },
  cancelBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
    paddingHorizontal: 9,
    paddingVertical: 9,
    borderRadius: 10,
  },
  cancelBtnText: { fontSize: 11, fontWeight: "700", color: "#DC2626" },
  occSection: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#F3F4F6",
  },
  occHeading: { fontSize: 12, fontWeight: "700", color: "#4B5563", marginBottom: 8 },
  noOccText: { fontSize: 12, color: "#9CA3AF", fontStyle: "italic" },
  occCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F9FAFB",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 12,
    padding: 10,
    marginBottom: 8,
  },
  occCardFallback: {
    backgroundColor: "#ECFDF5",
    borderColor: "#A7F3D0",
  },
  occTopRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 6, marginBottom: 4 },
  occDates: { fontSize: 12, fontWeight: "700", color: "#374151" },
  occTag: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 },
  occTagOrig: { backgroundColor: "#F3E8FF" },
  occTagFallback: { backgroundColor: "#D1FAE5" },
  occTagText: { fontSize: 10, fontWeight: "700" },
  occProduct: { fontSize: 13, fontWeight: "700", color: "#111827" },
  occOwner: { fontSize: 11, color: "#6B7280", marginTop: 2 },
  fallbackReasonText: { fontSize: 11, color: "#065F46", marginTop: 4, lineHeight: 15 },
  emptyState: { flex: 1, justifyContent: "center", alignItems: "center", paddingHorizontal: 32 },
  emptyIconCircle: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: "#F3E8FF",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 16,
  },
  emptyTitle: { fontSize: 20, fontWeight: "700", color: "#111827", marginBottom: 8 },
  emptyDesc: { fontSize: 14, color: "#6B7280", textAlign: "center", lineHeight: 20, marginBottom: 24 },
  exploreBtn: {
    backgroundColor: "#9333EA",
    paddingHorizontal: 28,
    paddingVertical: 13,
    borderRadius: 12,
  },
  exploreBtnText: { color: "#FFFFFF", fontWeight: "700", fontSize: 15 },
});
