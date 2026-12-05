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
import { ArrowLeft, Calendar, User, Star, Package, AlertCircle, Truck, ChevronRight, XCircle } from "lucide-react-native";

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
      const diffDays = Math.max(1, Math.round(Math.abs(end - start) / (1000 * 60 * 60 * 24)) + 1);

      let primaryImage = item.product?.primaryImage || "https://images.unsplash.com/photo-1555041469-a586c61ea9bc?auto=format&fit=crop&w=400&q=80";
      if (primaryImage.startsWith('/')) {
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
        startDate: start.toLocaleDateString(),
        endDate: end.toLocaleDateString(),
        numberOfDays: diffDays,
        pricePerDay: item.product?.pricePerDay || 0,
        ownerName: item.owner?.username || "Owner",
        ownerRating: Number(item.ownerRating || item.owner?.avgRating || 0).toFixed(1),
        canReturn,
        deliveryOption: item.deliveryOption,
        deliveryFee: item.deliveryFee,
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
      <View style={[styles.errorContainer, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color="#9333EA" />
      </View>
    );
  }

  if (!rental) {
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.errorText}>Rental not found</Text>
        <TouchableOpacity onPress={() => navigate(-1)} style={styles.backBtnError}>
          <Text style={styles.backBtnText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const handleReturnClick = () => {
    navigate(`/return-process/${rental.id}`);
  };

  const getStatusStyle = (status) => {
    switch (status) {
      case "active":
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

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigate(-1)}>
          <ArrowLeft size={24} color="#111827" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Rental Details</Text>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Product Card */}
        <View style={styles.card}>
          <Image source={{ uri: rental.productImage }} style={styles.productImage} />
          <View style={styles.cardInfo}>
            <View style={styles.titleRow}>
              <Text style={styles.productName}>{rental.productName}</Text>
              <View style={[styles.statusBadge, { backgroundColor: statusStyle.bg }]}>
                <Text style={[styles.statusText, { color: statusStyle.text }]}>
                  {rental.status}
                </Text>
              </View>
            </View>

            <View style={styles.amountCard}>
              <Text style={styles.amountLabel}>Total Amount Paid</Text>
              <Text style={styles.amountValue}>Rs. {rental.totalAmount.toLocaleString()}</Text>
            </View>
          </View>
        </View>

        {/* Duration Details */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Calendar size={20} color="#9333EA" style={{ marginRight: 8 }} />
            <Text style={styles.sectionTitle}>Rental Duration</Text>
          </View>
          
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Start Date:</Text>
            <Text style={styles.infoValue}>{rental.startDate}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>End Date:</Text>
            <Text style={styles.infoValue}>{rental.endDate}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Total Days:</Text>
            <Text style={styles.daysValue}>{rental.numberOfDays} days</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Price per Day:</Text>
            <Text style={styles.infoValue}>Rs. {rental.pricePerDay.toLocaleString()}</Text>
          </View>
        </View>

        {/* Owner Details */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <User size={20} color="#9333EA" style={{ marginRight: 8 }} />
            <Text style={styles.sectionTitle}>Owner Information</Text>
          </View>
          
          <View style={styles.ownerBox}>
            <View style={styles.avatarCircle}>
              <User size={30} color="#9333EA" />
            </View>
            <View>
              <Text style={styles.ownerName}>{rental.ownerName}</Text>
              <View style={styles.ownerRatingRow}>
                <Star size={14} color="#FBBF24" fill="#FBBF24" />
                <Text style={styles.ownerRatingText}>
                  {rental.ownerRating} <Text style={styles.ratingLabel}>Owner Rating</Text>
                </Text>
              </View>
            </View>
          </View>
        </View>

        {/* Action Banners */}
        {rental.canReturn && (
          <View style={styles.alertBanner}>
            <View style={styles.alertHeader}>
              <AlertCircle size={20} color="#6D28D9" style={{ marginRight: 10 }} />
              <Text style={styles.alertTitle}>Ready to Return?</Text>
            </View>
            <Text style={styles.alertDesc}>
              Make sure the product is in good condition and packed with all accessories before return.
            </Text>
            <View style={styles.bulletList}>
              <Text style={styles.bulletItem}>• Contact owner for pickup</Text>
              <Text style={styles.bulletItem}>• Clean the product if needed</Text>
              <Text style={styles.bulletItem}>• Pack all original accessories</Text>
            </View>
          </View>
        )}

        {rental.isActiveState && rental.hasDelivery && !rental.isDeliveredByRider && (
          <View style={[styles.alertBanner, { backgroundColor: "#EFF6FF", borderColor: "#BFDBFE" }]}>
            <View style={styles.alertHeader}>
              <Truck size={20} color="#1D4ED8" style={{ marginRight: 10 }} />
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
          <View style={[styles.alertBanner, { backgroundColor: "#FFFBEB", borderColor: "#FEF3C7" }]}>
            <View style={styles.alertHeader}>
              <AlertCircle size={20} color="#EA580C" style={{ marginRight: 10 }} />
              <Text style={[styles.alertTitle, { color: "#9A3412" }]}>Pending Owner Approval</Text>
            </View>
            <Text style={[styles.alertDesc, { color: "#C2410C" }]}>
              The owner will review and approve your rental request. If you change your mind, you can cancel this booking at any time.
            </Text>
          </View>
        )}

        {rental.status === "cancelled" && (
          <View style={[styles.alertBanner, { backgroundColor: "#FEF2F2", borderColor: "#FECACA" }]}>
            <View style={styles.alertHeader}>
              <XCircle size={20} color="#DC2626" style={{ marginRight: 10 }} />
              <Text style={[styles.alertTitle, { color: "#991B1B" }]}>Booking Cancelled</Text>
            </View>
            <Text style={[styles.alertDesc, { color: "#B91C1C" }]}>
              This booking request was cancelled. The reserved dates have been released and are now available for others.
            </Text>
          </View>
        )}

        {rental.status === "awaiting_return" && (
          <View style={[styles.alertBanner, { backgroundColor: "#FEF9C3", borderColor: "#FDE047" }]}>
            <View style={styles.alertHeader}>
              <AlertCircle size={20} color="#CA8A04" style={{ marginRight: 10 }} />
              <Text style={[styles.alertTitle, { color: "#854D0E" }]}>Awaiting Owner Confirmation</Text>
            </View>
            <Text style={[styles.alertDesc, { color: "#713F12" }]}>
              You have submitted a return request for this item. The owner will review the item condition and confirm the return.
            </Text>
          </View>
        )}

        {rental.status === "completed" && (
          <View style={styles.completedBanner}>
            <Package size={40} color="#16A34A" style={{ marginBottom: 10 }} />
            <Text style={styles.completedTitle}>Rental Completed</Text>
            <Text style={styles.completedDesc}>
              This rental has been successfully completed and rated.
            </Text>
          </View>
        )}

        {rental.hasDelivery && (
          <TouchableOpacity
            style={styles.deliveryTrackBanner}
            onPress={() => navigate(`/delivery-tracking/${rental.id}`)}
            activeOpacity={0.85}
          >
            <View style={styles.deliveryTrackIconBox}>
              <Truck size={22} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={styles.deliveryTrackTitle}>Live Courier Tracking</Text>
              <Text style={styles.deliveryTrackSubtitle}>
                View real-time map, rider location & send delivery request
              </Text>
            </View>
            <ChevronRight size={20} color="#9333EA" />
          </TouchableOpacity>
        )}

      </ScrollView>

      {/* Footer Return Button (Hidden for CourierDelivery until Rider status is Delivered!) */}
      {rental.canReturn && (
        <SafeAreaView style={styles.footer}>
          <TouchableOpacity 
            style={styles.returnBtn}
            onPress={handleReturnClick}
          >
            <Text style={styles.returnBtnText}>Return Item</Text>
          </TouchableOpacity>
        </SafeAreaView>
      )}

      {/* Footer Cancel Button for Pending */}
      {rental.status === "pending" && (
        <SafeAreaView style={styles.footer}>
          <TouchableOpacity 
            style={styles.cancelFooterBtn}
            onPress={handleCancelBooking}
            disabled={isCancelling}
          >
            {isCancelling ? (
              <ActivityIndicator color="#DC2626" />
            ) : (
              <View style={styles.cancelFooterBtnInner}>
                <XCircle size={20} color="#DC2626" style={{ marginRight: 8 }} />
                <Text style={styles.cancelFooterBtnText}>Cancel Booking Request</Text>
              </View>
            )}
          </TouchableOpacity>
        </SafeAreaView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F9FAFB",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 15,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#F3F4F6",
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 10,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#111827",
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 100,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    overflow: "hidden",
    elevation: 4,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    marginBottom: 20,
  },
  productImage: {
    width: "100%",
    height: 240,
  },
  cardInfo: {
    padding: 20,
  },
  titleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 10,
    marginBottom: 16,
  },
  productName: {
    flex: 1,
    fontSize: 19,
    fontWeight: "bold",
    color: "#111827",
    lineHeight: 25,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusText: {
    fontSize: 10,
    fontWeight: "bold",
    textTransform: "capitalize",
  },
  amountCard: {
    backgroundColor: "#F5F3FF",
    padding: 16,
    borderRadius: 16,
  },
  amountLabel: {
    fontSize: 12,
    color: "#6B7280",
    marginBottom: 4,
  },
  amountValue: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#9333EA",
  },
  section: {
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    padding: 20,
    marginBottom: 20,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 5,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#111827",
  },
  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  infoLabel: {
    fontSize: 14,
    color: "#6B7280",
  },
  infoValue: {
    fontSize: 14,
    fontWeight: "600",
    color: "#111827",
  },
  daysValue: {
    fontSize: 14,
    fontWeight: "bold",
    color: "#9333EA",
  },
  divider: {
    height: 1,
    backgroundColor: "#F3F4F6",
    marginVertical: 10,
  },
  ownerBox: {
    flexDirection: "row",
    alignItems: "center",
  },
  avatarCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: "#F5F3FF",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 15,
  },
  ownerName: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#111827",
    marginBottom: 4,
  },
  ownerRatingRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  ownerRatingText: {
    fontSize: 14,
    fontWeight: "bold",
    color: "#111827",
    marginLeft: 5,
  },
  ratingLabel: {
    fontSize: 12,
    color: "#6B7280",
    fontWeight: "normal",
  },
  alertBanner: {
    backgroundColor: "#F5F3FF",
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: "#DDD6FE",
    marginBottom: 20,
  },
  alertHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
  },
  alertTitle: {
    fontSize: 14,
    fontWeight: "bold",
    color: "#4C1D95",
  },
  alertDesc: {
    fontSize: 13,
    color: "#5B21B6",
    lineHeight: 18,
    marginBottom: 12,
  },
  bulletList: {
    gap: 4,
  },
  bulletItem: {
    fontSize: 12,
    color: "#5B21B6",
  },
  completedBanner: {
    backgroundColor: "#F0FDF4",
    borderRadius: 20,
    padding: 24,
    borderWidth: 1,
    borderColor: "#DCFCE7",
    alignItems: "center",
    marginBottom: 20,
  },
  completedTitle: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#166534",
    marginBottom: 4,
  },
  completedDesc: {
    fontSize: 12,
    color: "#15803D",
    textAlign: "center",
  },
  footer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "#FFFFFF",
    padding: 20,
    borderTopWidth: 1,
    borderTopColor: "#F3F4F6",
  },
  returnBtn: {
    backgroundColor: "#9333EA",
    height: 56,
    borderRadius: 16,
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#9333EA",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 8,
  },
  returnBtnText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "bold",
  },
  errorContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  errorText: {
    fontSize: 16,
    color: "#6B7280",
    marginBottom: 20,
  },
  backBtnError: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    backgroundColor: "#9333EA",
    borderRadius: 10,
  },
  backBtnText: {
    color: "#FFFFFF",
    fontWeight: "bold",
  },
  deliveryTrackBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F3E8FF",
    borderWidth: 1.5,
    borderColor: "#D8B4FE",
    borderRadius: 18,
    padding: 16,
    marginTop: 16,
    shadowColor: "#9333EA",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  deliveryTrackIconBox: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#9333EA",
    justifyContent: "center",
    alignItems: "center",
  },
  deliveryTrackTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#7C3AED",
  },
  deliveryTrackSubtitle: {
    fontSize: 12,
    color: "#6B21A8",
    marginTop: 2,
  },
  cancelFooterBtn: {
    backgroundColor: "#FEF2F2",
    height: 56,
    borderRadius: 16,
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
  cancelFooterBtnText: {
    color: "#DC2626",
    fontSize: 16,
    fontWeight: "bold",
  },
});
