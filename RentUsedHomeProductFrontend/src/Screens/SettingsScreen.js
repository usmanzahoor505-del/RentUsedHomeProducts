import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Alert,
  RefreshControl,
  Switch,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigate } from "react-router";
import {
  ArrowLeft,
  Repeat,
  StopCircle,
  SkipForward,
  Pause,
  Play,
  Bell,
  Heart,
  Calendar,
  ChevronRight,
  LogOut,
  ShieldCheck,
  User,
} from "lucide-react-native";
import axios from "axios";
import { API_URL } from "../utils/api";
import { useUser } from "../context/UserContext";
import { useDateFilter } from "../context/DateFilterContext";

export default function SettingsScreen() {
  const navigate = useNavigate();
  const { userId, userName, userEmail, userCity, isLoggedIn, logout } = useUser();
  const { clearDates } = useDateFilter();

  const [schedules, setSchedules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [stoppingAll, setStoppingAll] = useState(false);

  useEffect(() => {
    if (isLoggedIn && userId) {
      fetchSchedules();
    } else {
      setLoading(false);
    }
  }, [userId, isLoggedIn]);

  const fetchSchedules = async () => {
    try {
      const res = await axios.get(`${API_URL}/recurring/my/${userId}`);
      setSchedules(res.data || []);
    } catch (error) {
      console.error("Failed to fetch recurring schedules in Settings:", error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const activeOrPaused = schedules.filter(
    (s) => s.status === "Active" || s.status === "Paused"
  );

  const handleStopSchedule = (schedule) => {
    const label = schedule.isBundle && schedule.bundleName
      ? schedule.bundleName
      : (schedule.originalProduct?.title || "this item");
    Alert.alert(
      "Turn Off Recurring Schedule?",
      `Turning OFF "${label}" (${schedFreqLabel(schedule)}) will permanently stop future bookings and cancel any upcoming pending requests.`,
      [
        { text: "Keep ON", style: "cancel" },
        {
          text: "Yes, Turn Off",
          style: "destructive",
          onPress: async () => {
            try {
              setBusyId(schedule.recurringId);
              const res = await axios.put(`${API_URL}/recurring/cancel/${schedule.recurringId}`, {
                cancelUpcomingPending: true,
                reason: "Recurring schedule turned off from Settings",
              });
              Alert.alert("Recurring Stopped", res.data?.message || "Recurring process stopped.");
              fetchSchedules();
            } catch (error) {
              Alert.alert("Error", error.response?.data?.message || "Could not stop recurring schedule.");
            } finally {
              setBusyId(null);
            }
          },
        },
      ]
    );
  };

  const schedFreqLabel = (schedule) =>
    schedule.frequencyLabel || `${schedule.frequency || "Weekly"} • ${schedule.dayName || ""}`;

  const handleSkipNext = (schedule) => {
    Alert.alert(
      "Skip Next Occurrence?",
      `Skip the upcoming booking on ${schedule.nextOccurrenceDate}${schedule.scheduledTime ? ` (${schedule.scheduledTime})` : ""} and keep future occurrences active?`,
      [
        { text: "Back", style: "cancel" },
        {
          text: `Skip ${schedule.nextOccurrenceDate}`,
          onPress: async () => {
            try {
              setBusyId(schedule.recurringId);
              const res = await axios.post(`${API_URL}/recurring/skip-next/${schedule.recurringId}`);
              Alert.alert("Occurrence Skipped", res.data?.message || "Next occurrence skipped.");
              fetchSchedules();
            } catch (error) {
              Alert.alert("Error", error.response?.data?.message || "Could not skip occurrence.");
            } finally {
              setBusyId(null);
            }
          },
        },
      ]
    );
  };

  const handleTogglePause = async (schedule) => {
    const targetStatus = schedule.status === "Active" ? "Paused" : "Active";
    try {
      setBusyId(schedule.recurringId);
      await axios.put(`${API_URL}/recurring/status/${schedule.recurringId}`, {
        status: targetStatus,
      });
      fetchSchedules();
    } catch (error) {
      Alert.alert("Error", error.response?.data?.message || "Failed to update schedule.");
    } finally {
      setBusyId(null);
    }
  };

  const handleStopAllRecurring = () => {
    Alert.alert(
      "Stop ALL Recurring Bookings?",
      `This will stop all ${activeOrPaused.length} active/paused recurring schedule(s) and cancel any upcoming pending auto-booked requests.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Stop All Now",
          style: "destructive",
          onPress: async () => {
            try {
              setStoppingAll(true);
              const res = await axios.put(`${API_URL}/recurring/stop-all/${userId}`);
              Alert.alert("All Recurring Stopped", res.data?.message || "All recurring bookings stopped.");
              fetchSchedules();
            } catch (error) {
              Alert.alert("Error", error.response?.data?.message || "Failed to stop recurring bookings.");
            } finally {
              setStoppingAll(false);
            }
          },
        },
      ]
    );
  };

  const handleClearDates = () => {
    clearDates();
    Alert.alert("Date Filter Cleared", "Home screen date filters have been reset.");
  };

  const handleLogout = () => {
    Alert.alert("Logout", "Are you sure you want to sign out?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Logout",
        style: "destructive",
        onPress: () => {
          clearDates();
          logout();
          navigate("/login", { replace: true });
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.container}>
        {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => navigate(-1)}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <ArrowLeft size={22} color="#111827" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Settings</Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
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
      >
        {/* Account Card */}
        <View style={styles.card}>
          <View style={styles.accountRow}>
            <View style={styles.accountIconBox}>
              <User size={22} color="#9333EA" />
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={styles.accountName} numberOfLines={1}>{userName || "User"}</Text>
              <Text style={styles.accountSub} numberOfLines={1}>
                {userEmail || "—"}{userCity ? ` • ${userCity}` : ""}
              </Text>
            </View>
          </View>
        </View>

        {/* Recurring Bookings Control Center */}
        <View style={styles.sectionHeaderRow}>
          <View style={{ flexDirection: "row", alignItems: "center", flex: 1, marginRight: 8 }}>
            <Repeat size={16} color="#9333EA" style={{ marginRight: 6 }} />
            <Text style={styles.sectionTitle} numberOfLines={1}>Recurring Bookings Control Center</Text>
          </View>
          <TouchableOpacity onPress={() => navigate("/recurring-bookings")}>
            <Text style={styles.viewAllLink}>View All ({schedules.length})</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.card}>
          <Text style={styles.helperDesc}>
            Manage your active and paused recurring schedules below. Toggle any schedule OFF to stop it and release pending dates, or skip/pause individual runs.
          </Text>

          {loading ? (
            <ActivityIndicator size="small" color="#9333EA" style={{ marginVertical: 16 }} />
          ) : activeOrPaused.length === 0 ? (
            <View style={styles.emptyRecBox}>
              <ShieldCheck size={22} color="#16A34A" style={{ marginBottom: 6 }} />
              <Text style={styles.emptyRecTitle}>No Active Recurring Processes</Text>
              <Text style={styles.emptyRecSub}>
                You have no automatic recurring bookings running right now.
              </Text>
            </View>
          ) : (
            <>
              {activeOrPaused.map((sched) => {
                const isBusy = busyId === sched.recurringId;
                const isActive = sched.status === "Active";
                return (
                  <View key={sched.recurringId} style={styles.recItemCard}>
                    <View style={styles.recTopRow}>
                      <View style={{ flex: 1 }}>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                          <Text style={styles.recItemTitle} numberOfLines={1}>
                            {sched.isBundle && sched.bundleName
                              ? sched.bundleName
                              : sched.originalProduct?.title || "Product"}
                          </Text>
                          <View
                            style={[
                              styles.statusPill,
                              { backgroundColor: isActive ? "#DCFCE7" : "#FEF3C7" },
                            ]}
                          >
                            <Text
                              style={[
                                styles.statusPillText,
                                { color: isActive ? "#15803D" : "#B45309" },
                              ]}
                            >
                              {sched.status}
                            </Text>
                          </View>
                        </View>
                        <Text style={styles.recItemMeta}>
                          {sched.isBundle ? `${sched.itemCount || sched.bundleItems?.length} items • ` : ""}
                          {schedFreqLabel(sched)}
                        </Text>
                        <Text style={styles.recItemNext}>
                          Next: {sched.nextOccurrenceDate}
                          {sched.scheduledTime ? ` (${sched.scheduledTime})` : ""} • {sched.completedOccurrences}/{sched.totalOccurrences} booked
                        </Text>
                      </View>
                      {/* ON/OFF Switch — Turning OFF calls PUT /api/recurring/cancel/{id} */}
                      <View style={{ alignItems: "center" }}>
                        <Switch
                          value={true}
                          disabled={isBusy}
                          onValueChange={(val) => {
                            if (!val) handleStopSchedule(sched);
                          }}
                          trackColor={{ false: "#D1D5DB", true: "#C084FC" }}
                          thumbColor="#9333EA"
                        />
                        <Text style={{ fontSize: 9, fontWeight: "700", color: "#6D28D9" }}>ON</Text>
                      </View>
                    </View>

                    <View style={styles.recActionRow}>
                      <TouchableOpacity
                        style={styles.skipBtn}
                        onPress={() => handleSkipNext(sched)}
                        disabled={isBusy}
                      >
                        <SkipForward size={13} color="#6D28D9" style={{ marginRight: 4 }} />
                        <Text style={styles.skipBtnText} numberOfLines={1}>Skip Next</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.pauseBtn}
                        onPress={() => handleTogglePause(sched)}
                        disabled={isBusy}
                      >
                        {isActive ? (
                          <Pause size={13} color="#B45309" style={{ marginRight: 4 }} />
                        ) : (
                          <Play size={13} color="#15803D" style={{ marginRight: 4 }} />
                        )}
                        <Text
                          style={[
                            styles.pauseBtnText,
                            { color: isActive ? "#B45309" : "#15803D" },
                          ]}
                        >
                          {isActive ? "Pause" : "Resume"}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })}

              <TouchableOpacity
                style={styles.stopAllBtn}
                onPress={handleStopAllRecurring}
                disabled={stoppingAll}
              >
                {stoppingAll ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <StopCircle size={16} color="#FFFFFF" style={{ marginRight: 8 }} />
                    <Text style={styles.stopAllBtnText}>
                      Stop ALL Recurring Processes ({activeOrPaused.length})
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            </>
          )}
        </View>

        {/* General App Settings */}
        <Text style={[styles.sectionTitle, { marginBottom: 10, marginTop: 6 }]}>
          Quick Controls
        </Text>
        <View style={styles.card}>
          <TouchableOpacity style={styles.menuRow} onPress={() => navigate("/wishlist")}>
            <Heart size={18} color="#DC2626" style={{ marginRight: 12 }} />
            <Text style={styles.menuLabel}>Wishlist Keyword Alerts</Text>
            <ChevronRight size={18} color="#9CA3AF" />
          </TouchableOpacity>

          <View style={styles.divider} />

          <TouchableOpacity style={styles.menuRow} onPress={() => navigate("/notifications")}>
            <Bell size={18} color="#7C3AED" style={{ marginRight: 12 }} />
            <Text style={styles.menuLabel}>Notifications Center</Text>
            <ChevronRight size={18} color="#9CA3AF" />
          </TouchableOpacity>

          <View style={styles.divider} />

          <TouchableOpacity style={styles.menuRow} onPress={handleClearDates}>
            <Calendar size={18} color="#059669" style={{ marginRight: 12 }} />
            <Text style={styles.menuLabel}>Reset Home Date Filter</Text>
            <ChevronRight size={18} color="#9CA3AF" />
          </TouchableOpacity>
        </View>

        {/* Logout */}
        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
          <LogOut size={18} color="#DC2626" style={{ marginRight: 8 }} />
          <Text style={styles.logoutText}>Sign Out</Text>
        </TouchableOpacity>
      </ScrollView>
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
  headerTitle: { fontSize: 18, fontWeight: "700", color: "#111827" },
  scrollContent: { padding: 16, paddingBottom: 40 },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#F3F4F6",
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 5,
  },
  accountRow: { flexDirection: "row", alignItems: "center" },
  accountIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: "#F3E8FF",
    justifyContent: "center",
    alignItems: "center",
  },
  accountName: { fontSize: 16, fontWeight: "700", color: "#111827" },
  accountSub: { fontSize: 12, color: "#6B7280", marginTop: 2 },
  sectionHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  sectionTitle: { fontSize: 15, fontWeight: "800", color: "#111827" },
  viewAllLink: { fontSize: 13, fontWeight: "700", color: "#9333EA" },
  helperDesc: { fontSize: 12, color: "#6B7280", lineHeight: 18, marginBottom: 12 },
  emptyRecBox: {
    backgroundColor: "#F0FDF4",
    borderColor: "#DCFCE7",
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    alignItems: "center",
  },
  emptyRecTitle: { fontSize: 13, fontWeight: "700", color: "#166534" },
  emptyRecSub: { fontSize: 11, color: "#15803D", textAlign: "center", marginTop: 3 },
  recItemCard: {
    backgroundColor: "#F9FAFB",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
  },
  recTopRow: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 8 },
  recItemTitle: { fontSize: 14, fontWeight: "700", color: "#111827", flexShrink: 1 },
  recItemMeta: { fontSize: 12, color: "#6D28D9", fontWeight: "600", marginTop: 3 },
  recItemNext: { fontSize: 11, color: "#6B7280", marginTop: 2 },
  statusPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  statusPillText: { fontSize: 11, fontWeight: "700" },
  recActionRow: { flexDirection: "row", gap: 8, marginTop: 10 },
  skipBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F5F3FF",
    borderWidth: 1,
    borderColor: "#DDD6FE",
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: 9,
  },
  skipBtnText: { fontSize: 11, fontWeight: "700", color: "#6D28D9", flexShrink: 1 },
  pauseBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFBEB",
    borderWidth: 1,
    borderColor: "#FDE68A",
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 9,
  },
  pauseBtnText: { fontSize: 11, fontWeight: "700" },
  stopBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 9,
  },
  stopBtnText: { fontSize: 11, fontWeight: "700", color: "#DC2626" },
  stopAllBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#DC2626",
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    marginTop: 6,
  },
  stopAllBtnText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700", flexShrink: 1 },
  menuRow: { flexDirection: "row", alignItems: "center", paddingVertical: 10 },
  menuLabel: { flex: 1, fontSize: 14, fontWeight: "600", color: "#111827" },
  divider: { height: 1, backgroundColor: "#F3F4F6", marginVertical: 4 },
  logoutBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
    paddingVertical: 14,
    borderRadius: 14,
    marginTop: 4,
  },
  logoutText: { color: "#DC2626", fontSize: 15, fontWeight: "700" },
});
