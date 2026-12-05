import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Alert,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigate, useParams } from "react-router";
import {
  ArrowLeft,
  Calendar,
  User,
  Star,
  Package,
  AlertCircle,
  Truck,
  ChevronRight,
  XCircle,
} from "lucide-react-native";

import axios from "axios";
import { API_URL, IMAGE_BASE_URL } from "../utils/api";

export default function RentalDetailScreen() {
  const navigate = useNavigate();
  const { id } = useParams();
  const [rental, setRental] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isCancelling, setIsCancelling] = useState(false);

  useEffect(() => {
    fetchRental();
  }, [id]);

  const fetchRental = async () => {
    try {
      const res = await axios.get(`${API_URL}/rental/${id}`);
      const item = res.data;

      const start = item.startDate ? new Date(item.startDate) : new Date();
      const end = item.endDate ? new Date(item.endDate) : new Date();
      const diffDays = Math.max(
        1,
        Math.round(Math.abs(end - start) / (1000 * 60 * 60 * 24)) + 1
      );

      let primaryImage =
        item.product?.primaryImage ||
        "https://images.unsplash.com/photo-1555041469-a586c61ea9bc?auto=format&fit=crop&w=400&q=80";
      if (primaryImage.startsWith("/")) {
        primaryImage = IMAGE_BASE_URL + primaryImage;
      }

      const normStatus = (item.status || "pending").toLowerCase();
      const hasDelivery = item.deliveryOption === "CourierDelivery" || !!item.delivery;
      const delStatus = item.delivery?.status || null;
      const isDeliveredByRider = (delStatus || "").toLowerCase() === "delivered";
      const isActiveState = normStatus === "active" || normStatus === "rented";
      // Hide Return button for CourierDelivery until the rider marks status as Delivered!
      const canReturn = isActiveState && (!hasDelivery || isDeliveredByRider);

      setRental({
        id: item.rentalId,
        productImage: primaryImage,
        productName: item.product?.title || "Product",
        status: normStatus,
        totalAmount: item.totalAmount || 0,
        startDate: start.toLocaleDateString("en-PK", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        }),
        endDate: end.toLocaleDateString("en-PK", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        }),
        numberOfDays: diffDays,
        pricePerDay: item.product?.pricePerDay || 0,
        ownerId: item.owner?.userId || null,
        ownerName: item.owner?.username || "Owner",
        ownerRating: Number(item.ownerRating || item.owner?.avgRating || 0).toFixed(1),
        canReturn,
        deliveryOption: item.deliveryOption || "SelfPickup",
        deliveryFee: item.deliveryFee || 0,
        hasDelivery,
        deliveryStatus: delStatus,
        isDeliveredByRider,
        isActiveState,
      });
    } catch (error) {
      console.error("Fetch Rental Error:", error);
      Alert.alert("Error", "Could not load rental details. Please check your internet.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleCancelBooking = () => {
    Alert.alert(
      "Cancel Booking Request",
      "Are you sure you want to cancel this booking request? The reserved dates will be immediately freed for other users.",
      [
        { text: "Keep Booking", style: "cancel" },
        {
          text: "Yes, Cancel Booking",
          style: "destructive",
          onPress: async () => {
            try {
              setIsCancelling(true);
              const res = await axios.put(`${API_URL}/rental/cancel/${rental.id}`);
              Alert.alert(
                "Booking Cancelled",
                res.data?.message || "Booking request cancelled successfully."
              );
              fetchRental();
            } catch (error) {
              console.error("Cancel Booking Error:", error);
              Alert.alert(
                "Error",
                error.response?.data?.message || "Failed to cancel booking. Please try again."
              );
            } finally {
              setIsCancelling(false);
            }
          },
        },
      ]
    );
  };

  if (isLoading) {
    return (
      <SafeAreaView style={styles.centerContainer}>
        <ActivityIndicator size="large" color="#9333EA" />
        <Text style={styles.loadingText}>Loading rental details...</Text>
      </SafeAreaView>
    );
  }

  if (!rental) {
    return (
      <SafeAreaView style={styles.centerContainer}>
        <Text style={styles.errorText}>Rental not found</Text>
        <TouchableOpacity onPress={() => navigate(-1)} style={styles.backBtnError}>
          <Text style={styles.backBtnText}>Go Back</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  const getStatusStyle = (status) => {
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

  const statusStyle = getStatusStyle(rental.status);
  const formattedStatus = rental.status.replace(/_/g, " ").toUpperCase();

  return (
    <SafeAreaView style={styles.container}>
      {/* Clean Aligned Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigate(-1)}>
          <ArrowLeft size={22} color="#111827" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Rental Details</Text>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Product Card */}
        <View style={styles.card}>
          <Image
            source={{ uri: rental.productImage }}
            style={styles.productImage}
            resizeMode="cover"
          />
          <View style={styles.cardInfo}>
            <View style={styles.titleRow}>
              <Text style={styles.productName} numberOfLines={2}>
                {rental.productName}
              </Text>
              <View style={[styles.statusBadge, { backgroundColor: statusStyle.bg }]}>
                <Text style={[styles.statusText, { color: statusStyle.text }]}>
                  {formattedStatus}
                </Text>
              </View>
            </View>

            <View style={styles.amountCard}>
              <Text style={styles.amountLabel}>Total Amount Paid</Text>
              <Text style={styles.amountValue}>
                Rs. {rental.totalAmount.toLocaleString()}
              </Text>
            </View>
          </View>
        </View>

        {/* Duration & Delivery Details */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Calendar size={18} color="#9333EA" style={{ marginRight: 8 }} />
            <Text style={styles.sectionTitle}>Rental Summary</Text>
          </View>

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Start Date</Text>
            <Text style={styles.infoValue}>{rental.startDate}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>End Date</Text>
            <Text style={styles.infoValue}>{rental.endDate}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Total Days</Text>
            <Text style={styles.daysValue}>
              {rental.numberOfDays} {rental.numberOfDays === 1 ? "day" : "days"}
            </Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Delivery Option</Text>
            <Text style={styles.infoValue}>
              {rental.hasDelivery ? "Courier Delivery" : "Self-Pickup"}
            </Text>
          </View>
          {rental.hasDelivery && (
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Rider Status</Text>
              <Text
                style={[
                  styles.infoValue,
                  { color: rental.isDeliveredByRider ? "#15803D" : "#7C3AED" },
                ]}
              >
                {rental.deliveryStatus || "Pending"}
              </Text>
            </View>
          )}
          <View style={styles.divider} />
          <View style={[styles.infoRow, { marginBottom: 0 }]}>
            <Text style={styles.infoLabel}>Price per Day</Text>
            <Text style={styles.infoValue}>
              Rs. {rental.pricePerDay.toLocaleString()}
            </Text>
          </View>
        </View>

        {/* Owner Details */}
        <TouchableOpacity
          style={styles.section}
          activeOpacity={0.85}
          onPress={() => rental.ownerId && navigate(`/vendor/${rental.ownerId}`)}
        >
          <View style={styles.sectionHeader}>
            <User size={18} color="#9333EA" style={{ marginRight: 8 }} />
            <Text style={styles.sectionTitle}>Owner Information</Text>
          </View>

          <View style={styles.ownerBox}>
            <View style={styles.avatarCircle}>
              <User size={24} color="#9333EA" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.ownerName} numberOfLines={1}>
                {rental.ownerName}
              </Text>
              <View style={styles.ownerRatingRow}>
                <Star size={14} color="#FBBF24" fill="#FBBF24" />
                <Text style={styles.ownerRatingText}>
                  {rental.ownerRating}{" "}
                  <Text style={styles.ratingLabel}>Owner Rating</Text>
                </Text>
              </View>
            </View>
            <ChevronRight size={18} color="#9CA3AF" />
          </View>
        </TouchableOpacity>

        {/* Live Courier Tracking Banner */}
        {rental.hasDelivery && (
          <TouchableOpacity
            style={styles.deliveryTrackBanner}
            onPress={() => navigate(`/delivery-tracking/${rental.id}`)}
            activeOpacity={0.85}
          >
            <View style={styles.deliveryTrackIconBox}>
              <Truck size={20} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1, marginLeft: 12, marginRight: 8 }}>
              <Text style={styles.deliveryTrackTitle}>
                {rental.isDeliveredByRider ? "Item Delivered" : "Track Live Delivery"}
              </Text>
              <Text style={styles.deliveryTrackSubtitle}>
                {rental.isDeliveredByRider
                  ? "Courier confirmed dropoff — view delivery details"
                  : `Status: ${rental.deliveryStatus || "Pending"} • View live rider map`}
              </Text>
            </View>
            <ChevronRight size={20} color="#9333EA" />
          </TouchableOpacity>
        )}

        {/* Status Banners */}
        {rental.canReturn && (
          <View style={styles.alertBanner}>
            <View style={styles.alertHeader}>
              <AlertCircle size={18} color="#6D28D9" style={{ marginRight: 8 }} />
              <Text style={styles.alertTitle}>Ready to Return?</Text>
            </View>
            <Text style={styles.alertDesc}>
              Make sure the product is in good condition and packed with all accessories before return.
            </Text>
            <View style={styles.bulletList}>
              <Text style={styles.bulletItem}>• Contact owner for handover</Text>
              <Text style={styles.bulletItem}>• Clean the product if needed</Text>
              <Text style={styles.bulletItem}>• Pack all original accessories</Text>
            </View>
          </View>
        )}

        {rental.isActiveState && rental.hasDelivery && !rental.isDeliveredByRider && (
          <View style={[styles.alertBanner, { backgroundColor: "#EFF6FF", borderColor: "#BFDBFE" }]}>
            <View style={styles.alertHeader}>
              <Truck size={18} color="#1D4ED8" style={{ marginRight: 8 }} />
              <Text style={[styles.alertTitle, { color: "#1E40AF" }]}>
                Delivery in Progress ({rental.deliveryStatus || "Pending"})
              </Text>
            </View>
            <Text style={[styles.alertDesc, { color: "#1E3A8A", marginBottom: 0 }]}>
              The Return button will appear automatically once the delivery rider marks this product as Delivered.
            </Text>
          </View>
        )}

        {rental.status === "pending" && (
          <View style={[styles.alertBanner, { backgroundColor: "#FFFBEB", borderColor: "#FDE68A" }]}>
            <View style={styles.alertHeader}>
              <AlertCircle size={18} color="#EA580C" style={{ marginRight: 8 }} />
              <Text style={[styles.alertTitle, { color: "#9A3412" }]}>
                Pending Owner Approval
              </Text>
            </View>
            <Text style={[styles.alertDesc, { color: "#B45309", marginBottom: 0 }]}>
              The owner will review and approve your rental request. You can cancel this booking anytime before approval.
            </Text>
          </View>
        )}

        {rental.status === "cancelled" && (
          <View style={[styles.alertBanner, { backgroundColor: "#FEF2F2", borderColor: "#FECACA" }]}>
            <View style={styles.alertHeader}>
              <XCircle size={18} color="#DC2626" style={{ marginRight: 8 }} />
              <Text style={[styles.alertTitle, { color: "#991B1B" }]}>
                Booking Cancelled
              </Text>
            </View>
            <Text style={[styles.alertDesc, { color: "#B91C1C", marginBottom: 0 }]}>
              This booking request was cancelled and the reserved dates have been released.
            </Text>
          </View>
        )}

        {rental.status === "awaiting_return" && (
          <View style={[styles.alertBanner, { backgroundColor: "#FEFCE8", borderColor: "#FEF08A" }]}>
            <View style={styles.alertHeader}>
              <AlertCircle size={18} color="#CA8A04" style={{ marginRight: 8 }} />
              <Text style={[styles.alertTitle, { color: "#854D0E" }]}>
                Awaiting Owner Confirmation
              </Text>
            </View>
            <Text style={[styles.alertDesc, { color: "#713F12", marginBottom: 0 }]}>
              Your return request has been submitted. The owner will inspect and confirm the return.
            </Text>
          </View>
        )}

        {rental.status === "completed" && (
          <View style={styles.completedBanner}>
            <Package size={36} color="#16A34A" style={{ marginBottom: 8 }} />
            <Text style={styles.completedTitle}>Rental Completed</Text>
            <Text style={styles.completedDesc}>
              This rental has been successfully completed and rated.
            </Text>
          </View>
        )}
      </ScrollView>

      {/* Non-Absolute Clean Footer (Never Overlaps Content & No Nested SafeAreaView!) */}
      {rental.canReturn && (
        <View style={styles.footer}>
          <TouchableOpacity
            style={styles.returnBtn}
            onPress={() => navigate(`/return-process/${rental.id}`)}
            activeOpacity={0.85}
          >
            <Text style={styles.returnBtnText}>Tap to Return Item</Text>
          </TouchableOpacity>
        </View>
      )}

      {rental.status === "pending" && (
        <View style={styles.footer}>
          <TouchableOpacity
            style={styles.cancelFooterBtn}
            onPress={handleCancelBooking}
            disabled={isCancelling}
            activeOpacity={0.85}
          >
            {isCancelling ? (
              <ActivityIndicator color="#DC2626" />
            ) : (
              <View style={styles.cancelFooterBtnInner}>
                <XCircle size={18} color="#DC2626" style={{ marginRight: 8 }} />
                <Text style={styles.cancelFooterBtnText}>Cancel Booking Request</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F9FAFB" },
  centerContainer: {
    flex: 1,
    backgroundColor: "#F9FAFB",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  loadingText: { marginTop: 10, fontSize: 14, color: "#6B7280" },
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
  headerTitle: { fontSize: 18, fontWeight: "800", color: "#111827" },
  scrollContent: { padding: 16, paddingBottom: 24 },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    elevation: 3,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    marginBottom: 14,
  },
  productImage: { width: "100%", height: 210, backgroundColor: "#E5E7EB" },
  cardInfo: { padding: 16 },
  titleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 10,
    marginBottom: 14,
  },
  productName: {
    flex: 1,
    fontSize: 18,
    fontWeight: "800",
    color: "#111827",
    lineHeight: 24,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    alignSelf: "flex-start",
  },
  statusText: { fontSize: 10, fontWeight: "800" },
  amountCard: {
    backgroundColor: "#F5F3FF",
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#EDE9FE",
  },
  amountLabel: { fontSize: 12, color: "#6B7280", marginBottom: 2 },
  amountValue: { fontSize: 22, fontWeight: "800", color: "#9333EA" },
  section: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 5,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
  },
  sectionTitle: { fontSize: 15, fontWeight: "800", color: "#111827" },
  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  infoLabel: { fontSize: 13, color: "#6B7280", marginRight: 12 },
  infoValue: {
    fontSize: 13,
    fontWeight: "700",
    color: "#111827",
    flexShrink: 1,
    textAlign: "right",
  },
  daysValue: { fontSize: 13, fontWeight: "800", color: "#9333EA" },
  divider: { height: 1, backgroundColor: "#F3F4F6", marginVertical: 10 },
  ownerBox: { flexDirection: "row", alignItems: "center" },
  avatarCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#F5F3FF",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  ownerName: { fontSize: 15, fontWeight: "800", color: "#111827", marginBottom: 3 },
  ownerRatingRow: { flexDirection: "row", alignItems: "center" },
  ownerRatingText: { fontSize: 13, fontWeight: "700", color: "#111827", marginLeft: 5 },
  ratingLabel: { fontSize: 12, color: "#6B7280", fontWeight: "400" },
  deliveryTrackBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F3E8FF",
    borderWidth: 1.5,
    borderColor: "#D8B4FE",
    borderRadius: 16,
    padding: 14,
    marginBottom: 14,
  },
  deliveryTrackIconBox: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#9333EA",
    justifyContent: "center",
    alignItems: "center",
  },
  deliveryTrackTitle: { fontSize: 14, fontWeight: "800", color: "#6B21A8" },
  deliveryTrackSubtitle: { fontSize: 11, color: "#7C3AED", marginTop: 2, lineHeight: 16 },
  alertBanner: {
    backgroundColor: "#F5F3FF",
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: "#DDD6FE",
    marginBottom: 14,
  },
  alertHeader: { flexDirection: "row", alignItems: "center", marginBottom: 6 },
  alertTitle: { fontSize: 14, fontWeight: "800", color: "#4C1D95", flex: 1 },
  alertDesc: { fontSize: 12, color: "#5B21B6", lineHeight: 18, marginBottom: 10 },
  bulletList: { gap: 4 },
  bulletItem: { fontSize: 12, color: "#5B21B6" },
  completedBanner: {
    backgroundColor: "#F0FDF4",
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: "#BBF7D0",
    alignItems: "center",
    marginBottom: 14,
  },
  completedTitle: { fontSize: 15, fontWeight: "800", color: "#166534", marginBottom: 4 },
  completedDesc: { fontSize: 12, color: "#15803D", textAlign: "center" },
  footer: {
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: "#F3F4F6",
  },
  returnBtn: {
    backgroundColor: "#9333EA",
    height: 52,
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
    elevation: 4,
  },
  returnBtnText: { color: "#FFFFFF", fontSize: 15, fontWeight: "800" },
  cancelFooterBtn: {
    backgroundColor: "#FEF2F2",
    height: 52,
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1.5,
    borderColor: "#FECACA",
  },
  cancelFooterBtnInner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  cancelFooterBtnText: { color: "#DC2626", fontSize: 15, fontWeight: "800" },
  errorText: { fontSize: 16, color: "#6B7280", marginBottom: 16 },
  backBtnError: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    backgroundColor: "#9333EA",
    borderRadius: 10,
  },
  backBtnText: { color: "#FFFFFF", fontWeight: "700" },
});
