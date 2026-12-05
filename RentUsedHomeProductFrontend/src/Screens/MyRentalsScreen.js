import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  StyleSheet,
  FlatList,
  ActivityIndicator,
  Alert,
  RefreshControl,
  Modal,
  ScrollView,
  Switch,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigate } from "react-router";
import {
  ArrowLeft,
  Package,
  Clock,
  CheckCircle,
  Star,
  User,
  ChevronRight,
  ChevronDown,
  Truck,
  XCircle,
  MapPin,
  Repeat,
  Calendar,
  Sparkles,
  X,
} from "lucide-react-native";
import DatePicker from "react-native-date-picker";
import { format } from "date-fns";
import { emptyRentalsMessage } from "../data/products";

import axios from "axios";
import { API_URL, IMAGE_BASE_URL } from "../utils/api";
import { useUser } from "../context/UserContext";

const RECURRING_FREQ_OPTIONS = [
  { value: "SameDay", label: "Same Day" },
  { value: "Daily", label: "Date / Daily" },
  { value: "Weekly", label: "Weekly" },
  { value: "Monthly", label: "Monthly" },
];

const RECURRING_DAY_OPTIONS = [
  { value: 0, short: "Sun" },
  { value: 1, short: "Mon" },
  { value: 2, short: "Tue" },
  { value: 3, short: "Wed" },
  { value: 4, short: "Thu" },
  { value: 5, short: "Fri" },
  { value: 6, short: "Sat" },
];

export default function MyRentalsScreen() {
  const navigate = useNavigate();
  const { userId, userCity } = useUser();
  const [rentals, setRentals] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Set as Recurring Modal State (for Completed rentals where recurringId == null)
  const [recurringModalRental, setRecurringModalRental] = useState(null);
  const [recFrequency, setRecFrequency] = useState("Weekly");
  const [recDateTime, setRecDateTime] = useState(new Date());
  const [recDayOfWeek, setRecDayOfWeek] = useState(new Date().getDay());
  const [recDuration, setRecDuration] = useState(1);
  const [recOccurrences, setRecOccurrences] = useState(4);
  const [recAutoFallback, setRecAutoFallback] = useState(true);
  const [openRecDatePicker, setOpenRecDatePicker] = useState(false);
  const [submittingRec, setSubmittingRec] = useState(false);

  useEffect(() => {
    if (userId) {
      fetchRentals();
    } else {
      setIsLoading(false);
    }
  }, [userId]);

  const fetchRentals = async (showSpinner = true) => {
    if (showSpinner) setIsLoading(true);
    try {
      const response = await axios.get(`${API_URL}/rental/byrenter/${userId}`);

      const mappedRentals = (response.data || []).map((item) => {
        const start = new Date(item.startDate);
        const end = new Date(item.endDate);
        // Inclusive day count: 16 to 18 = 3 days, same day = 1 day
        const diffDays = Math.max(
          1,
          Math.round(Math.abs(end - start) / (1000 * 60 * 60 * 24)) + 1
        );

        let imgUrl =
          item.product?.primaryImage ||
          "https://images.unsplash.com/photo-1555041469-a586c61ea9bc?auto=format&fit=crop&w=400&q=80";
        if (imgUrl.startsWith("/")) {
          imgUrl = IMAGE_BASE_URL + imgUrl;
        }

        return {
          id: item.rentalId,
          productId: item.product?.productId || null,
          productImage: imgUrl,
          productName: item.product?.title || "Product",
          owner: item.owner || { userId: 0, username: "Owner" },
          ownerRating: Number(item.ownerRating || item.owner?.avgRating || 0).toFixed(1),
          startDate: start.toLocaleDateString("en-PK", { day: "2-digit", month: "short", year: "numeric" }),
          endDate: end.toLocaleDateString("en-PK", { day: "2-digit", month: "short", year: "numeric" }),
          numberOfDays: diffDays,
          totalAmount: item.totalAmount || 0,
          status: (item.status || "pending").toLowerCase(),
          recurringId: item.recurringId ?? null,
          deliveryOption: item.deliveryOption || "SelfPickup",
          deliveryFee: item.deliveryFee || 0,
          deliveryId: item.deliveryId || null,
          deliveryStatus: item.deliveryStatus || null,
          productRating: item.productRating || 0,
        };
      });
      setRentals(mappedRentals);
    } catch (error) {
      console.error("Failed to fetch rentals", error);
    } finally {
      setIsLoading(false);
      setRefreshing(false);
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case "active":
      case "rented":
        return { bg: "#EFF6FF", text: "#1D4ED8" };
      case "pending":
        return { bg: "#FFF7ED", text: "#EA580C" };
      case "completed":
        return { bg: "#DCFCE7", text: "#15803D" };
      case "awaiting_return":
        return { bg: "#FEF9C3", text: "#A16207" };
      case "return_approved":
        return { bg: "#F5F3FF", text: "#7C3AED" };
      case "cancelled":
        return { bg: "#FEF2F2", text: "#DC2626" };
      default:
        return { bg: "#F3F4F6", text: "#4B5563" };
    }
  };

  const handleCancelBooking = (rentalId, productName) => {
    Alert.alert(
      "Cancel Booking Request",
      `Are you sure you want to cancel your booking request for "${productName}"? The dates will be freed immediately for other users.`,
      [
        { text: "Keep Booking", style: "cancel" },
        {
          text: "Yes, Cancel",
          style: "destructive",
          onPress: async () => {
            try {
              const res = await axios.put(`${API_URL}/rental/cancel/${rentalId}`);
              Alert.alert(
                "Booking Cancelled",
                res.data?.message || "Booking request cancelled successfully."
              );
              fetchRentals(false);
            } catch (error) {
              console.error("Failed to cancel rental", error);
              Alert.alert(
                "Error",
                error.response?.data?.message || "Failed to cancel booking."
              );
            }
          },
        },
      ]
    );
  };

  const openSetAsRecurringModal = (rental) => {
    const now = new Date();
    setRecFrequency("Weekly");
    setRecDateTime(now);
    setRecDayOfWeek(now.getDay());
    setRecDuration(Math.max(1, rental.numberOfDays || 1));
    setRecOccurrences(4);
    setRecAutoFallback(true);
    setRecurringModalRental(rental);
  };

  const handleSubmitRecurringFromRental = async () => {
    if (!recurringModalRental || !recurringModalRental.productId || !userId) return;
    try {
      setSubmittingRec(true);
      const targetDateObj = recFrequency === "SameDay" ? new Date() : recDateTime;
      const formattedFirstOccurrence = `${format(targetDateObj, "yyyy-MM-dd")}T${format(recDateTime, "HH:mm:00")}`;
      const resolvedDow = recFrequency === "Weekly" ? recDayOfWeek : targetDateObj.getDay();
      const isDelivery = recurringModalRental.deliveryOption === "CourierDelivery";

      const res = await axios.post(`${API_URL}/recurring`, {
        RenterId: userId,
        ProductId: recurringModalRental.productId,
        DayOfWeek: resolvedDow,
        Frequency: recFrequency,
        DurationDays: recDuration,
        TotalOccurrences: Math.max(2, Math.min(12, recOccurrences)),
        FirstOccurrenceDate: formattedFirstOccurrence,
        DeliveryOption: isDelivery ? "CourierDelivery" : "SelfPickup",
        DeliveryAddress: isDelivery ? `${userCity || "Rawalpindi"}, Pakistan` : null,
        DeliveryFee: isDelivery ? (recurringModalRental.deliveryFee || 250) : 0,
        AutoFallbackEnabled: recAutoFallback,
        ProcessFirstImmediately: true,
      });

      const firstOcc = res.data?.firstOccurrence;
      setRecurringModalRental(null);

      if (firstOcc && firstOcc.booked === false) {
        Alert.alert(
          "Not Available",
          firstOcc.message || res.data?.message || "This product is not available for the selected date/time."
        );
        return;
      }

      if (firstOcc && (firstOcc.usedFallback || firstOcc.switchedWholeBundleToSameOwner)) {
        Alert.alert(
          "Similar Product Booked!",
          firstOcc.message || res.data?.message,
          [
            {
              text: "View Recurring Schedules",
              onPress: () => navigate("/recurring-bookings"),
            },
          ]
        );
        fetchRentals(false);
        return;
      }

      Alert.alert(
        "Recurring Schedule Started!",
        firstOcc?.message || res.data?.message || "Recurring booking created successfully!",
        [
          {
            text: "View Recurring Schedules",
            onPress: () => navigate("/recurring-bookings"),
          },
        ]
      );
      fetchRentals(false);
    } catch (error) {
      Alert.alert(
        "Recurring Failed",
        error.response?.data?.message || "Could not create recurring schedule."
      );
    } finally {
      setSubmittingRec(false);
    }
  };

  const renderRental = ({ item }) => {
    const statusStyle = getStatusColor(item.status);
    const isCourier = item.deliveryOption === "CourierDelivery";
    const isDeliveredByRider = (item.deliveryStatus || "").toLowerCase() === "delivered";
    const deliveryStatusLabel = item.deliveryStatus || "Pending";
    const isActiveState = item.status === "active" || item.status === "rented";
    // Return button ONLY shows for SelfPickup when Active, OR CourierDelivery AFTER courier confirms dropoff ("Delivered")
    const canShowReturn = isActiveState && (!isCourier || isDeliveredByRider);

    const getDeliveryBadgePalette = (statusVal) => {
      const s = (statusVal || "").toLowerCase();
      if (s === "delivered") return { bg: "#DCFCE7", text: "#15803D" };
      if (s === "intransit") return { bg: "#DBEAFE", text: "#1D4ED8" };
      if (s === "assigned") return { bg: "#F3E8FF", text: "#7C3AED" };
      return { bg: "#FEF3C7", text: "#B45309" };
    };
    const delBadgePalette = getDeliveryBadgePalette(deliveryStatusLabel);

    return (
      <TouchableOpacity
        style={styles.rentalCard}
        onPress={() => navigate("/rental-detail/" + item.id)}
        activeOpacity={0.9}
      >
        <View style={styles.imageContainer}>
          <Image source={{ uri: item.productImage }} style={styles.productImage} resizeMode="cover" />

          {/* Delivery Mode Pill (Top-Left) */}
          <View
            style={[
              styles.deliveryModePill,
              isCourier && isDeliveredByRider && { backgroundColor: "#15803D" },
            ]}
          >
            {isCourier ? (
              isDeliveredByRider ? (
                <CheckCircle size={11} color="#FFFFFF" style={{ marginRight: 4 }} />
              ) : (
                <Truck size={11} color="#FFFFFF" style={{ marginRight: 4 }} />
              )
            ) : (
              <MapPin size={11} color="#FFFFFF" style={{ marginRight: 4 }} />
            )}
            <Text style={styles.deliveryModeText} numberOfLines={1}>
              {isCourier
                ? isDeliveredByRider
                  ? "Item Delivered"
                  : `Delivery: ${deliveryStatusLabel}`
                : "Self-Pickup"}
            </Text>
          </View>

          {/* Status Pill (Top-Right) */}
          <View style={[styles.statusBadge, { backgroundColor: statusStyle.bg }]}>
            <Text style={[styles.statusText, { color: statusStyle.text }]}>
              {item.status.replace(/_/g, " ").toUpperCase()}
            </Text>
          </View>
        </View>

        <View style={styles.cardContent}>
          <Text style={styles.productName} numberOfLines={2}>
            {item.productName}
          </Text>

          <TouchableOpacity
            style={styles.ownerRow}
            onPress={(e) => {
              e.stopPropagation();
              if (item.owner?.userId) navigate("/vendor/" + item.owner.userId);
            }}
          >
            <View style={styles.ownerAvatarBox}>
              <User size={14} color="#7C3AED" />
            </View>
            <View style={styles.ownerInfo}>
              <Text style={styles.ownerLabel}>Rented from</Text>
              <Text style={styles.ownerName} numberOfLines={1}>
                {item.owner?.username || "Owner"}
              </Text>
            </View>
            <View style={styles.ratingBox}>
              <Star size={13} color="#FBBF24" fill="#FBBF24" />
              <Text style={styles.ratingValue}>{item.ownerRating}</Text>
            </View>
          </TouchableOpacity>

          <View style={styles.detailsBox}>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Dates</Text>
              <Text style={styles.detailValue}>
                {item.startDate === item.endDate
                  ? item.startDate
                  : `${item.startDate} → ${item.endDate}`}
              </Text>
            </View>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Duration</Text>
              <Text style={styles.detailValue}>
                {item.numberOfDays} {item.numberOfDays === 1 ? "day" : "days"}
              </Text>
            </View>
            {isCourier && (
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Delivery Status</Text>
                <View style={[styles.inlineStatusPill, { backgroundColor: delBadgePalette.bg }]}>
                  <Text style={[styles.inlineStatusPillText, { color: delBadgePalette.text }]}>
                    {isDeliveredByRider ? "Item Delivered" : deliveryStatusLabel}
                  </Text>
                </View>
              </View>
            )}
            {isCourier && item.deliveryFee > 0 && (
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Delivery Fee</Text>
                <Text style={styles.detailValue}>Rs. {item.deliveryFee.toLocaleString()}</Text>
              </View>
            )}
            <View style={styles.divider} />
            <View style={[styles.detailRow, { marginBottom: 0 }]}>
              <Text style={styles.totalLabel}>Total Paid</Text>
              <Text style={styles.totalValue}>Rs. {item.totalAmount.toLocaleString()}</Text>
            </View>
          </View>

          {/* Clean Aligned Action Area */}
          <View style={styles.actionRow}>
            {item.status === "pending" ? (
              <View style={{ gap: 8 }}>
                <View style={styles.pendingActionRow}>
                  <View style={styles.pendingBadgeRow}>
                    <Clock size={14} color="#EA580C" style={{ marginRight: 6 }} />
                    <Text style={styles.pendingActionStatusText} numberOfLines={1}>
                      Pending Approval
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.cancelBookingBtn}
                    onPress={(e) => {
                      e.stopPropagation();
                      handleCancelBooking(item.id, item.productName);
                    }}
                  >
                    <XCircle size={13} color="#DC2626" style={{ marginRight: 4 }} />
                    <Text style={styles.cancelBookingBtnText}>Cancel</Text>
                  </TouchableOpacity>
                </View>

                {isCourier && !isDeliveredByRider && (
                  <TouchableOpacity
                    style={styles.trackDeliveryBtn}
                    onPress={(e) => {
                      e.stopPropagation();
                      navigate(`/delivery-tracking/${item.id}`);
                    }}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", flex: 1, marginRight: 8 }}>
                      <Truck size={15} color="#7C3AED" style={{ marginRight: 6 }} />
                      <Text style={styles.trackDeliveryBtnText} numberOfLines={1}>Track Live Delivery</Text>
                    </View>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <View style={[styles.inlineStatusPill, { backgroundColor: delBadgePalette.bg }]}>
                        <Text style={[styles.inlineStatusPillText, { color: delBadgePalette.text }]}>
                          {deliveryStatusLabel}
                        </Text>
                      </View>
                      <ChevronRight size={16} color="#7C3AED" />
                    </View>
                  </TouchableOpacity>
                )}
              </View>
            ) : item.status === "cancelled" ? (
              <View style={styles.cancelledAction}>
                <XCircle size={15} color="#DC2626" style={{ marginRight: 6 }} />
                <Text style={styles.cancelledText}>Booking Cancelled</Text>
              </View>
            ) : isActiveState ? (
              canShowReturn ? (
                <View style={{ gap: 8 }}>
                  {isCourier && isDeliveredByRider && (
                    <View style={styles.deliveredBadgeBar}>
                      <CheckCircle size={15} color="#15803D" style={{ marginRight: 6 }} />
                      <Text style={styles.deliveredBadgeBarText}>Item Delivered</Text>
                    </View>
                  )}
                  <TouchableOpacity
                    style={styles.activeAction}
                    onPress={(e) => {
                      e.stopPropagation();
                      navigate("/return-process/" + item.id);
                    }}
                  >
                    <Text style={styles.activeActionText}>Tap to Return Item</Text>
                    <ChevronRight size={16} color="#6D28D9" />
                  </TouchableOpacity>
                </View>
              ) : (
                <TouchableOpacity
                  style={styles.trackDeliveryBtn}
                  onPress={(e) => {
                    e.stopPropagation();
                    navigate(`/delivery-tracking/${item.id}`);
                  }}
                >
                  <View style={{ flexDirection: "row", alignItems: "center", flex: 1, marginRight: 8 }}>
                    <Truck size={15} color="#7C3AED" style={{ marginRight: 6 }} />
                    <Text style={styles.trackDeliveryBtnText} numberOfLines={1}>
                      Track Live Delivery
                    </Text>
                  </View>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <View style={[styles.inlineStatusPill, { backgroundColor: delBadgePalette.bg }]}>
                      <Text style={[styles.inlineStatusPillText, { color: delBadgePalette.text }]}>
                        {deliveryStatusLabel}
                      </Text>
                    </View>
                    <ChevronRight size={16} color="#7C3AED" />
                  </View>
                </TouchableOpacity>
              )
            ) : item.status === "completed" ? (
              <View style={{ gap: 8 }}>
                {item.productRating > 0 ? (
                  <View style={styles.completedAction}>
                    <CheckCircle size={15} color="#16A34A" style={{ marginRight: 6 }} />
                    <Text style={styles.completedText}>Completed & Rated</Text>
                  </View>
                ) : (
                  <TouchableOpacity
                    style={styles.activeAction}
                    onPress={(e) => {
                      e.stopPropagation();
                      navigate("/customer-rate-return/" + item.id);
                    }}
                  >
                    <Text style={styles.activeActionText}>Rate Owner & Product</Text>
                    <Star size={16} color="#9333EA" fill="#9333EA" />
                  </TouchableOpacity>
                )}

                {item.recurringId == null && item.productId && (
                  <TouchableOpacity
                    style={styles.setRecurringBtn}
                    onPress={(e) => {
                      e.stopPropagation();
                      openSetAsRecurringModal(item);
                    }}
                    activeOpacity={0.85}
                  >
                    <Repeat size={15} color="#7C3AED" style={{ marginRight: 8 }} />
                    <Text style={styles.setRecurringBtnText}>
                      Set as Recurring (Same Day / Date-Daily / Weekly / Monthly)
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            ) : item.status === "awaiting_return" ? (
              <View style={styles.pendingAction}>
                <Clock size={15} color="#CA8A04" style={{ marginRight: 6 }} />
                <Text style={styles.pendingText}>Awaiting Owner Confirmation</Text>
              </View>
            ) : item.status === "return_approved" ? (
              <TouchableOpacity
                style={styles.activeAction}
                onPress={(e) => {
                  e.stopPropagation();
                  navigate("/customer-rate-return/" + item.id);
                }}
              >
                <Text style={styles.activeActionText}>Rate Owner & Product</Text>
                <Star size={16} color="#9333EA" fill="#9333EA" />
              </TouchableOpacity>
            ) : null}
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigate(-1)}>
          <ArrowLeft size={22} color="#111827" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>My Rentals</Text>
        <View style={styles.countPill}>
          <Text style={styles.countPillText}>{rentals.length}</Text>
        </View>
      </View>

      {isLoading ? (
        <View style={styles.loaderContainer}>
          <ActivityIndicator size="large" color="#9333EA" />
          <Text style={styles.loadingText}>Fetching your rentals...</Text>
        </View>
      ) : (
        <FlatList
          data={rentals}
          renderItem={renderRental}
          keyExtractor={(item) => item.id.toString()}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                fetchRentals(false);
              }}
              colors={["#9333EA"]}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <View style={styles.emptyIconBox}>
                <Package size={56} color="#D1D5DB" />
              </View>
              <Text style={styles.emptyTitle}>{emptyRentalsMessage.title}</Text>
              <Text style={styles.emptyDesc}>{emptyRentalsMessage.description}</Text>
              <TouchableOpacity
                style={styles.browseBtn}
                onPress={() => navigate("/home")}
              >
                <Text style={styles.browseBtnText}>Browse Products</Text>
              </TouchableOpacity>
            </View>
          }
        />
      )}
      {/* Set as Recurring Modal for Completed Rentals */}
      <Modal
        visible={!!recurringModalRental}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setRecurringModalRental(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1, marginRight: 10 }}>
                <Text style={styles.modalTitle}>Set as Recurring</Text>
                <Text style={styles.modalSub} numberOfLines={1}>
                  {recurringModalRental?.productName || "Product"}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.modalCloseBtn}
                onPress={() => setRecurringModalRental(null)}
              >
                <X size={20} color="#374151" />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              {/* Frequency */}
              <Text style={styles.modalLabel}>Frequency:</Text>
              <View style={styles.modalFreqGrid}>
                {RECURRING_FREQ_OPTIONS.map((opt) => {
                  const active = recFrequency === opt.value;
                  return (
                    <TouchableOpacity
                      key={opt.value}
                      style={[styles.modalFreqChip, active && styles.modalFreqChipActive]}
                      onPress={() => {
                        setRecFrequency(opt.value);
                        if (opt.value === "SameDay") {
                          const now = new Date();
                          const next = new Date(recDateTime);
                          next.setFullYear(now.getFullYear(), now.getMonth(), now.getDate());
                          setRecDateTime(next);
                        }
                      }}
                    >
                      <Text
                        style={[styles.modalFreqText, active && styles.modalFreqTextActive]}
                        numberOfLines={1}
                      >
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Date & Time Picker */}
              <Text style={styles.modalLabel}>
                {recFrequency === "SameDay" ? "Today's Time (HH:mm):" : "Start Date & Time:"}
              </Text>
              <TouchableOpacity
                style={styles.modalPickerBtn}
                onPress={() => setOpenRecDatePicker(true)}
              >
                <View style={{ flexDirection: "row", alignItems: "center", flex: 1 }}>
                  {recFrequency === "SameDay" ? (
                    <Clock size={17} color="#9333EA" style={{ marginRight: 8 }} />
                  ) : (
                    <Calendar size={17} color="#9333EA" style={{ marginRight: 8 }} />
                  )}
                  <Text style={styles.modalPickerText} numberOfLines={1}>
                    {recFrequency === "SameDay"
                      ? `Today • ${format(recDateTime, "HH:mm")}`
                      : `${format(recDateTime, "MMM dd, yyyy")} • ${format(recDateTime, "HH:mm")}`}
                  </Text>
                </View>
                <ChevronDown size={17} color="#9CA3AF" />
              </TouchableOpacity>

              <DatePicker
                modal
                open={openRecDatePicker}
                date={recDateTime}
                mode={recFrequency === "SameDay" ? "time" : "datetime"}
                minimumDate={recFrequency === "SameDay" ? undefined : new Date()}
                onConfirm={(picked) => {
                  setOpenRecDatePicker(false);
                  setRecDateTime(picked);
                  if (recFrequency === "Weekly") setRecDayOfWeek(picked.getDay());
                }}
                onCancel={() => setOpenRecDatePicker(false)}
              />

              {/* Day of Week (Weekly only) */}
              {recFrequency === "Weekly" && (
                <>
                  <Text style={styles.modalLabel}>Day of Week:</Text>
                  <View style={styles.modalDayRow}>
                    {RECURRING_DAY_OPTIONS.map((d) => {
                      const active = recDayOfWeek === d.value;
                      return (
                        <TouchableOpacity
                          key={d.value}
                          style={[styles.modalDayChip, active && styles.modalDayChipActive]}
                          onPress={() => setRecDayOfWeek(d.value)}
                        >
                          <Text
                            style={[styles.modalDayText, active && styles.modalDayTextActive]}
                            numberOfLines={1}
                          >
                            {d.short}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </>
              )}

              {/* Duration & Occurrences Steppers */}
              <View style={styles.modalStepperRow}>
                <View style={styles.modalStepperBox}>
                  <Text style={styles.modalStepperLabel}>Duration (Days)</Text>
                  <View style={styles.modalStepperCtrl}>
                    <TouchableOpacity
                      style={styles.modalStepBtn}
                      onPress={() => setRecDuration((v) => Math.max(1, v - 1))}
                    >
                      <Text style={styles.modalStepBtnTxt}>−</Text>
                    </TouchableOpacity>
                    <Text style={styles.modalStepVal}>{recDuration}</Text>
                    <TouchableOpacity
                      style={styles.modalStepBtn}
                      onPress={() => setRecDuration((v) => Math.min(30, v + 1))}
                    >
                      <Text style={styles.modalStepBtnTxt}>+</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                <View style={styles.modalStepperBox}>
                  <Text style={styles.modalStepperLabel}>Occurrences (2–12)</Text>
                  <View style={styles.modalStepperCtrl}>
                    <TouchableOpacity
                      style={styles.modalStepBtn}
                      onPress={() => setRecOccurrences((v) => Math.max(2, v - 1))}
                    >
                      <Text style={styles.modalStepBtnTxt}>−</Text>
                    </TouchableOpacity>
                    <Text style={styles.modalStepVal}>{recOccurrences}x</Text>
                    <TouchableOpacity
                      style={styles.modalStepBtn}
                      onPress={() => setRecOccurrences((v) => Math.min(12, v + 1))}
                    >
                      <Text style={styles.modalStepBtnTxt}>+</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>

              {/* Smart Auto-Fallback */}
              <View style={styles.modalFallbackRow}>
                <View style={{ flexDirection: "row", alignItems: "center", flex: 1, marginRight: 8 }}>
                  <Sparkles size={16} color="#7C3AED" style={{ marginRight: 8 }} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.modalFallbackTitle}>Smart Auto-Fallback</Text>
                    <Text style={styles.modalFallbackDesc}>
                      Auto-book the best-rated similar item if this product is unavailable.
                    </Text>
                  </View>
                </View>
                <Switch
                  value={recAutoFallback}
                  onValueChange={setRecAutoFallback}
                  trackColor={{ false: "#D1D5DB", true: "#A7F3D0" }}
                  thumbColor={recAutoFallback ? "#059669" : "#F9FAFB"}
                />
              </View>

              <TouchableOpacity
                style={[styles.modalSubmitBtn, submittingRec && { opacity: 0.65 }]}
                onPress={handleSubmitRecurringFromRental}
                disabled={submittingRec}
              >
                {submittingRec ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <>
                    <Repeat size={17} color="#FFFFFF" style={{ marginRight: 8 }} />
                    <Text style={styles.modalSubmitText}>Confirm Recurring Schedule</Text>
                  </>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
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
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#F3F4F6",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  headerTitle: { fontSize: 19, fontWeight: "800", color: "#111827", flex: 1 },
  countPill: {
    backgroundColor: "#F3E8FF",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  countPillText: { fontSize: 12, fontWeight: "800", color: "#7C3AED" },
  loaderContainer: { flex: 1, justifyContent: "center", alignItems: "center" },
  loadingText: { marginTop: 12, fontSize: 14, color: "#6B7280" },
  listContent: { padding: 16, paddingBottom: 40 },
  rentalCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    overflow: "hidden",
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    elevation: 3,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
  },
  imageContainer: {
    position: "relative",
    width: "100%",
    height: 170,
    backgroundColor: "#E5E7EB",
  },
  productImage: { width: "100%", height: "100%" },
  deliveryModePill: {
    position: "absolute",
    top: 10,
    left: 10,
    maxWidth: "56%",
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(17, 24, 39, 0.78)",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
  },
  deliveryModeText: { fontSize: 10, fontWeight: "700", color: "#FFFFFF", flexShrink: 1 },
  statusBadge: {
    position: "absolute",
    top: 10,
    right: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
  },
  statusText: { fontSize: 10, fontWeight: "800" },
  cardContent: { padding: 16 },
  productName: {
    fontSize: 16,
    fontWeight: "800",
    color: "#111827",
    lineHeight: 22,
    marginBottom: 10,
  },
  ownerRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#F3F4F6",
    marginBottom: 10,
  },
  ownerAvatarBox: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#F3E8FF",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 10,
  },
  ownerInfo: { flex: 1, marginRight: 8 },
  ownerLabel: { fontSize: 10, color: "#6B7280" },
  ownerName: { fontSize: 13, fontWeight: "700", color: "#111827" },
  ratingBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFBEB",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  ratingValue: { fontSize: 12, fontWeight: "700", color: "#B45309", marginLeft: 4 },
  detailsBox: {
    backgroundColor: "#F9FAFB",
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: "#F3F4F6",
  },
  detailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 6,
  },
  detailLabel: { fontSize: 12, color: "#6B7280", marginRight: 10 },
  detailValue: {
    fontSize: 12,
    fontWeight: "700",
    color: "#111827",
    flexShrink: 1,
    textAlign: "right",
  },
  divider: { height: 1, backgroundColor: "#E5E7EB", marginVertical: 8 },
  totalLabel: { fontSize: 13, fontWeight: "700", color: "#374151" },
  totalValue: { fontSize: 16, fontWeight: "800", color: "#9333EA" },
  actionRow: { marginTop: 4 },
  activeAction: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#F5F3FF",
    borderWidth: 1,
    borderColor: "#DDD6FE",
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 12,
  },
  activeActionText: { fontSize: 13, fontWeight: "800", color: "#6D28D9" },
  trackDeliveryBtn: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#FAF5FF",
    borderWidth: 1,
    borderColor: "#E9D5FF",
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 12,
  },
  trackDeliveryBtnText: { fontSize: 13, fontWeight: "800", color: "#6D28D9", flexShrink: 1 },
  inlineStatusPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  inlineStatusPillText: {
    fontSize: 10,
    fontWeight: "800",
  },
  deliveredBadgeBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#ECFDF5",
    borderWidth: 1,
    borderColor: "#A7F3D0",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  deliveredBadgeBarText: {
    fontSize: 12,
    fontWeight: "800",
    color: "#15803D",
  },
  completedAction: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F0FDF4",
    borderWidth: 1,
    borderColor: "#BBF7D0",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
  },
  completedText: { fontSize: 13, fontWeight: "700", color: "#15803D", flexShrink: 1 },
  pendingAction: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FEFCE8",
    borderWidth: 1,
    borderColor: "#FEF08A",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
  },
  pendingText: { fontSize: 13, fontWeight: "700", color: "#A16207", flexShrink: 1 },
  pendingActionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#FFFBEB",
    borderColor: "#FDE68A",
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    gap: 8,
  },
  pendingBadgeRow: { flexDirection: "row", alignItems: "center", flex: 1 },
  pendingActionStatusText: { fontSize: 12, fontWeight: "700", color: "#B45309", flexShrink: 1 },
  cancelBookingBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FEF2F2",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#FECACA",
  },
  cancelBookingBtnText: { fontSize: 11, fontWeight: "800", color: "#DC2626" },
  cancelledAction: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FEF2F2",
    borderColor: "#FECACA",
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
  },
  cancelledText: { fontSize: 13, fontWeight: "700", color: "#DC2626" },
  emptyState: { alignItems: "center", paddingVertical: 80 },
  emptyIconBox: {
    width: 104,
    height: 104,
    borderRadius: 52,
    backgroundColor: "#F3F4F6",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 16,
  },
  emptyTitle: { fontSize: 18, fontWeight: "800", color: "#111827", marginBottom: 8 },
  emptyDesc: {
    fontSize: 13,
    color: "#6B7280",
    textAlign: "center",
    lineHeight: 20,
    marginBottom: 24,
    paddingHorizontal: 24,
  },
  browseBtn: {
    backgroundColor: "#9333EA",
    paddingHorizontal: 28,
    paddingVertical: 14,
    borderRadius: 14,
    elevation: 3,
  },
  browseBtnText: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
  setRecurringBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FAF5FF",
    borderWidth: 1.5,
    borderColor: "#D8B4FE",
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 12,
  },
  setRecurringBtnText: {
    flex: 1,
    fontSize: 12,
    fontWeight: "800",
    color: "#7C3AED",
    lineHeight: 17,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(17, 24, 39, 0.55)",
    justifyContent: "flex-end",
  },
  modalSheet: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    maxHeight: "88%",
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  modalTitle: { fontSize: 18, fontWeight: "800", color: "#111827" },
  modalSub: { fontSize: 13, color: "#6B7280", marginTop: 2 },
  modalCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#F3F4F6",
    justifyContent: "center",
    alignItems: "center",
  },
  modalLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: "#374151",
    marginTop: 8,
    marginBottom: 8,
  },
  modalFreqGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 6,
  },
  modalFreqChip: {
    width: "48%",
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 10,
    backgroundColor: "#F3F4F6",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    alignItems: "center",
  },
  modalFreqChipActive: {
    backgroundColor: "#F3E8FF",
    borderColor: "#9333EA",
  },
  modalFreqText: { fontSize: 12, fontWeight: "700", color: "#4B5563" },
  modalFreqTextActive: { color: "#7C3AED" },
  modalPickerBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#F9FAFB",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 48,
    marginBottom: 6,
  },
  modalPickerText: { fontSize: 13, fontWeight: "700", color: "#111827" },
  modalDayRow: { flexDirection: "row", gap: 4, marginBottom: 8 },
  modalDayChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: "#F3F4F6",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    alignItems: "center",
  },
  modalDayChipActive: { backgroundColor: "#9333EA", borderColor: "#9333EA" },
  modalDayText: { fontSize: 11, fontWeight: "700", color: "#374151" },
  modalDayTextActive: { color: "#FFFFFF" },
  modalStepperRow: { flexDirection: "row", gap: 10, marginTop: 6, marginBottom: 10 },
  modalStepperBox: {
    flex: 1,
    backgroundColor: "#F9FAFB",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 12,
    padding: 10,
    alignItems: "center",
  },
  modalStepperLabel: { fontSize: 11, fontWeight: "700", color: "#4B5563", marginBottom: 8 },
  modalStepperCtrl: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    width: "100%",
  },
  modalStepBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: "#F3E8FF",
    borderWidth: 1,
    borderColor: "#DDD6FE",
    justifyContent: "center",
    alignItems: "center",
  },
  modalStepBtnTxt: { fontSize: 16, fontWeight: "800", color: "#7C3AED" },
  modalStepVal: { fontSize: 15, fontWeight: "800", color: "#111827" },
  modalFallbackRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FAF5FF",
    borderWidth: 1,
    borderColor: "#E9D5FF",
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
  },
  modalFallbackTitle: { fontSize: 12, fontWeight: "800", color: "#581C87" },
  modalFallbackDesc: { fontSize: 11, color: "#6B21A8", marginTop: 2 },
  modalSubmitBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#9333EA",
    height: 50,
    borderRadius: 14,
    marginBottom: 10,
  },
  modalSubmitText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
});
