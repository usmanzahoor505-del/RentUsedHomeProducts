import React, { useState } from "react";
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Dimensions,
  Alert,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useNavigate, useParams } from "react-router";
import {
  ArrowLeft,
  Star,
  MapPin,
  Calendar,
  Shield,
  Heart,
  Bell,
  ChevronLeft,
  ChevronRight,
  CalendarCheck,
  AlertCircle,
} from "lucide-react-native";
import { format } from "date-fns";
import { useDateFilter } from "../context/DateFilterContext";
import { useUser } from "../context/UserContext";

import axios from "axios";
import { API_URL, IMAGE_BASE_URL } from "../utils/api";
import StarRating from "../Components/StarRating";

const { width } = Dimensions.get("window");

export default function ProductDetailScreen() {
  const navigate = useNavigate();
  const { id } = useParams();
  
  const { startDate, numberOfDays, hasDatesSelected, getEndDate } = useDateFilter();
  const { isLoggedIn, user, userId } = useUser();
  
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [inWishlist, setInWishlist] = useState(false);
  const [product, setProduct] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isAvailableForDates, setIsAvailableForDates] = useState(true);
  const [availabilityMessage, setAvailabilityMessage] = useState("");
  
  const endDate = getEndDate();

  React.useEffect(() => {
    fetchProduct();
  }, [id]);

  React.useEffect(() => {
    if (isLoggedIn && userId && id) {
      checkWishlistStatus();
    }
  }, [id, userId, isLoggedIn]);

  const checkWishlistStatus = async () => {
    try {
      const res = await axios.get(`${API_URL}/wishlist/check/${userId}/${id}`);
      setInWishlist(res.data.inWishlist);
    } catch (err) {
      console.error("Failed to check wishlist status:", err);
    }
  };

  const handleToggleWishlist = async () => {
    if (!isLoggedIn || !userId) {
      Alert.alert("Login Required", "Please log in to save items to your wishlist.");
      navigate("/login");
      return;
    }
    try {
      const res = await axios.post(`${API_URL}/wishlist/toggle`, {
        userId: userId,
        productId: parseInt(id),
        desiredStartDate: hasDatesSelected && startDate ? format(startDate, "yyyy-MM-dd") : null,
        desiredEndDate: hasDatesSelected && endDate ? format(endDate, "yyyy-MM-dd") : null,
        notifyOnAvailable: true,
      });
      setInWishlist(res.data.inWishlist);
      Alert.alert(
        res.data.inWishlist ? "❤️ Added to Wishlist" : "Removed from Wishlist",
        res.data.message
      );
    } catch (err) {
      console.error("Failed to toggle wishlist:", err);
      Alert.alert("Error", "Could not update wishlist.");
    }
  };

  React.useEffect(() => {
    if (product && hasDatesSelected && endDate) {
      checkAvailability();
    }
  }, [product, startDate, endDate, hasDatesSelected]);

  const fetchProduct = async () => {
    try {
      setIsLoading(true);
      const res = await axios.get(`${API_URL}/products/${id}`);
      setProduct(res.data);
    } catch (error) {
      console.error("Failed to fetch product details", error);
    } finally {
      setIsLoading(false);
    }
  };

  const checkAvailability = async () => {
    try {
      const formattedStart = format(startDate, 'yyyy-MM-dd');
      const formattedEnd = format(endDate, 'yyyy-MM-dd');
      const res = await axios.get(`${API_URL}/rental/availability/${id}?startDate=${formattedStart}&endDate=${formattedEnd}`);
      setIsAvailableForDates(res.data.available);
      setAvailabilityMessage(res.data.message || "");
    } catch (error) {
      console.error("Failed to check availability", error);
      setIsAvailableForDates(false);
      setAvailabilityMessage("Could not verify date availability.");
    }
  };

  if (isLoading) {
    return (
      <SafeAreaView style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color="#9333EA" />
      </SafeAreaView>
    );
  }

  if (!product) {
    return (
      <SafeAreaView style={[styles.container, { justifyContent: 'center', alignItems: 'center', padding: 24 }]}>
        <AlertCircle size={44} color="#DC2626" />
        <Text style={{ fontSize: 16, fontWeight: "700", color: "#111827", marginTop: 12 }}>Product not found</Text>
        <TouchableOpacity
          style={{ marginTop: 16, backgroundColor: "#9333EA", paddingHorizontal: 20, paddingVertical: 11, borderRadius: 12 }}
          onPress={() => navigate(-1)}
        >
          <Text style={{ color: "#FFFFFF", fontWeight: "700" }}>Go Back</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  const productImages = product.images && product.images.length > 0 
    ? product.images
        .filter(img => img && img.imageUrl)
        .map(img => img.imageUrl.startsWith('/') ? IMAGE_BASE_URL + img.imageUrl : img.imageUrl)
    : ["https://images.unsplash.com/photo-1555041469-a586c61ea9bc?auto=format&fit=crop&w=400&q=80"];
  if (productImages.length === 0) {
    productImages.push("https://images.unsplash.com/photo-1555041469-a586c61ea9bc?auto=format&fit=crop&w=400&q=80");
  }

  const nextImage = () => {
    setCurrentImageIndex((prev) => (prev + 1) % productImages.length);
  };

  const prevImage = () => {
    setCurrentImageIndex((prev) => (prev - 1 + productImages.length) % productImages.length);
  };

  const handleBooking = () => {
    if (!isLoggedIn) {
      navigate("/login");
      return;
    }
    if (isOwner) {
      Alert.alert("Your Listing", "You cannot rent your own product.");
      return;
    }
    if (hasDatesSelected && !isAvailableForDates) {
      Alert.alert(
        "Dates Unavailable",
        availabilityMessage || "This product is already booked for your selected dates. Please choose different dates or set an alert."
      );
      return;
    }
    navigate("/booking/" + product.productId);
  };

  const isOwner = Boolean(isLoggedIn && userId && (product.userId === userId || product.owner?.userId === userId || product.ownerId === userId));

  return (
    <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
      {/* Floating Header */}
      <View style={styles.header}>
        <TouchableOpacity 
          style={styles.backBtn} 
          onPress={() => navigate(-1)}
        >
          <ArrowLeft size={22} color="#111827" />
        </TouchableOpacity>
        <TouchableOpacity 
          style={styles.backBtn} 
          onPress={handleToggleWishlist}
        >
          <Heart size={22} color={inWishlist ? "#EF4444" : "#111827"} fill={inWishlist ? "#EF4444" : "none"} />
        </TouchableOpacity>
      </View>

      <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        {/* Carousel */}
        <View style={styles.carouselContainer}>
          <Image source={{ uri: productImages[currentImageIndex] }} style={styles.mainImage} />
          
          {productImages.length > 1 && (
            <View style={styles.carouselControls}>
              <TouchableOpacity style={styles.arrowBtn} onPress={prevImage} activeOpacity={0.8}>
                <ChevronLeft size={20} color="#111827" />
              </TouchableOpacity>
              <TouchableOpacity style={styles.arrowBtn} onPress={nextImage} activeOpacity={0.8}>
                <ChevronRight size={20} color="#111827" />
              </TouchableOpacity>
            </View>
          )}

          {hasDatesSelected ? (
            <View style={[styles.badge, { backgroundColor: isAvailableForDates ? "#22C55E" : "#EF4444" }]}>
              <Text style={styles.badgeText}>
                {isAvailableForDates ? (product.status === "Rented" ? "Advance Available" : "Available") : "Already Booked"}
              </Text>
            </View>
          ) : product.status === "Rented" ? (
            <View style={[styles.badge, { backgroundColor: "#F59E0B" }]}>
              <Text style={styles.badgeText}>Currently Rented</Text>
            </View>
          ) : (
            <View style={[styles.badge, { backgroundColor: "#22C55E" }]}>
              <Text style={styles.badgeText}>Available</Text>
            </View>
          )}

          <View style={styles.dotsContainer}>
            {(product.images && product.images.length > 0 ? product.images : [1]).map((_, index) => (
              <View 
                key={index} 
                style={[styles.dot, index === currentImageIndex && styles.activeDot]} 
              />
            ))}
          </View>
        </View>

        {/* Product Details */}
        <View style={styles.detailsBox}>
          {hasDatesSelected ? (
            <View style={[styles.statusBanner, { 
              backgroundColor: isAvailableForDates ? "#F0FDF4" : "#FEF2F2", 
              borderColor: isAvailableForDates ? "#DCFCE7" : "#FEE2E2" 
            }]}>
              {isAvailableForDates ? <CalendarCheck size={20} color="#166534" /> : <AlertCircle size={20} color="#991B1B" />}
              <View style={styles.statusInfo}>
                <Text style={[styles.statusTitle, { color: isAvailableForDates ? "#166534" : "#991B1B" }]}>
                  {isAvailableForDates 
                    ? (product.status === "Rented" ? "✓ Available for Advance Booking" : "✓ Available for your dates")
                    : "✗ Already booked for selected dates"}
                </Text>
                <Text style={styles.statusDates}>
                  {format(startDate, "MMM dd")} - {format(endDate, "MMM dd")} ({numberOfDays} {numberOfDays === 1 ? "day" : "days"})
                </Text>
                {isAvailableForDates && product.status === "Rented" && (
                  <Text style={[styles.statusDates, { color: "#059669", marginTop: 2, fontSize: 12 }]}>
                    Product is rented right now, but free for your future dates!
                  </Text>
                )}
                {!isAvailableForDates && (
                  <Text style={[styles.statusDates, { color: "#DC2626", marginTop: 2, fontSize: 12 }]}>
                    {availabilityMessage || "Already booked for these dates. Choose other dates or add to wishlist for instant alerts."}
                  </Text>
                )}
              </View>
            </View>
          ) : product.status === "Rented" ? (
            <View style={[styles.statusBanner, { backgroundColor: "#FFFBEB", borderColor: "#FDE68A" }]}>
              <AlertCircle size={20} color="#D97706" />
              <View style={styles.statusInfo}>
                <Text style={[styles.statusTitle, { color: "#B45309" }]}>
                  Currently Rented Out
                </Text>
                <Text style={styles.statusDates}>
                  In use today. Select future dates to book in advance, or save to wishlist for instant alerts!
                </Text>
              </View>
            </View>
          ) : null}

          <Text style={styles.title}>{product.title}</Text>
          
          <View style={styles.metaRow}>
            <View style={styles.ratingBox}>
              <StarRating
                rating={product.avgRating || 0}
                size={15}
                showValue={true}
                showCount={true}
                reviewCount={product.reviewCount || product.reviews?.length || 0}
              />
            </View>
            <View style={styles.locationBox}>
              <MapPin size={15} color="#6B7280" />
              <Text style={styles.locationText} numberOfLines={1}>{product.location || "Location N/A"}</Text>
            </View>
          </View>

          {/* Owner Details */}
          <TouchableOpacity 
            style={styles.ownerCard}
            onPress={() => product.owner?.userId && navigate("/vendor/" + product.owner.userId)}
          >
            <View style={styles.ownerInfo}>
              {product.owner?.profileImageUrl ? (
                <Image
                  source={{
                    uri: product.owner.profileImageUrl.startsWith("/")
                      ? `${IMAGE_BASE_URL}${product.owner.profileImageUrl}`
                      : product.owner.profileImageUrl,
                  }}
                  style={styles.avatar}
                />
              ) : (
                <View style={[styles.avatar, { justifyContent: 'center', alignItems: 'center', backgroundColor: '#F3F4F6' }]}>
                  <Text style={{ fontSize: 20, color: '#6B7280' }}>
                    {product.owner?.username?.[0]?.toUpperCase() || "U"}
                  </Text>
                </View>
              )}
              <View style={{ flex: 1 }}>
                <Text style={styles.ownerName} numberOfLines={1}>{product.owner?.username || "Vendor"}</Text>
                <View style={styles.ownerRating}>
                  <Star size={12} color="#FBBF24" fill="#FBBF24" />
                  <Text style={styles.ownerRatingText}>View Owner Profile</Text>
                </View>
              </View>
            </View>
            <ChevronRight size={18} color="#9CA3AF" />
          </TouchableOpacity>

          {/* Pricing Card */}
          <View style={styles.priceCard}>
            <Text style={styles.priceLabel}>Rental Price</Text>
            <Text style={styles.priceValue}>
              Rs. {product.pricePerDay?.toLocaleString() || "0"}
              <Text style={styles.priceUnit}>/day</Text>
            </Text>
          </View>

          {/* Condition & Description */}
          <View style={styles.conditionSection}>
            <View style={styles.conditionHeader}>
              <Text style={styles.conditionTitle}>Condition</Text>
              <Text style={styles.conditionScore}>
                {product.condition != null ? `${product.condition}/10` : "Good"}
              </Text>
            </View>
          </View>

          <View style={styles.descriptionSection}>
            <Text style={styles.sectionTitle}>Description</Text>
            <Text style={styles.descriptionText}>{product.description}</Text>
          </View>


          {/* Features */}
          <View style={styles.featuresGrid}>
            <View style={styles.featureItem}>
              <Calendar size={24} color="#9333EA" />
              <Text style={styles.featureLabel}>Advance</Text>
              <Text style={styles.featureValue}>Booking</Text>
            </View>
            <View style={styles.featureItem}>
              <Shield size={24} color="#16A34A" />
              <Text style={styles.featureLabel}>Verified</Text>
              <Text style={styles.featureValue}>Owner</Text>
            </View>
          </View>

          {/* Ratings & Customer Reviews Section */}
          <View style={styles.reviewsSection}>
            <View style={styles.reviewsSectionHeader}>
              <Text style={styles.reviewsSectionTitle}>Ratings & Reviews</Text>
              <View style={styles.reviewBadge}>
                <Text style={styles.reviewBadgeText}>
                  {product.reviewCount || product.reviews?.length || 0} {((product.reviewCount || product.reviews?.length || 0) === 1) ? "Review" : "Reviews"}
                </Text>
              </View>
            </View>

            {/* Overall Rating Summary Card */}
            <View style={styles.ratingSummaryCard}>
              <Text style={styles.bigRatingScore}>
                {product.avgRating && product.avgRating > 0 ? product.avgRating.toFixed(1) : "0.0"}
              </Text>
              <StarRating
                rating={product.avgRating || 0}
                size={20}
                spacing={3}
                containerStyle={{ marginTop: 6, marginBottom: 6 }}
              />
              <Text style={styles.ratingSubtext}>
                Based on {product.reviewCount || product.reviews?.length || 0} verified {((product.reviewCount || product.reviews?.length || 0) === 1) ? "review" : "reviews"}
              </Text>
            </View>

            {/* Individual Reviews List */}
            {product.reviews && product.reviews.length > 0 ? (
              <View style={styles.reviewsList}>
                {product.reviews.map((rev, idx) => (
                  <View key={rev.rentalId || idx} style={styles.reviewItemCard}>
                    <View style={styles.reviewItemHeader}>
                      <View style={styles.reviewerAvatar}>
                        <Text style={styles.reviewerAvatarText}>
                          {(rev.renterName || "R")[0]?.toUpperCase()}
                        </Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <View style={styles.reviewerNameRow}>
                          <Text style={styles.reviewerNameText} numberOfLines={1}>
                            {rev.renterName || "Verified Renter"}
                          </Text>
                          <Text style={styles.verifiedTag}>Verified Renter</Text>
                        </View>
                        <Text style={styles.reviewDateText}>
                          {rev.endDate ? format(new Date(rev.endDate), "MMM dd, yyyy") : "Recent"}
                        </Text>
                      </View>
                    </View>

                    {/* Star Rating for this review */}
                    <View style={styles.reviewStarsRow}>
                      <StarRating
                        rating={rev.productRating || 5}
                        size={13}
                        showValue={true}
                      />
                    </View>

                    {/* Review text */}
                    {rev.productReview ? (
                      <Text style={styles.reviewCommentText}>
                        "{rev.productReview}"
                      </Text>
                    ) : (
                      <Text style={styles.noCommentText}>
                        Left a {Number(rev.productRating || 5).toFixed(1)}-star rating without additional comments.
                      </Text>
                    )}
                  </View>
                ))}
              </View>
            ) : (
              <View style={styles.noReviewsBox}>
                <Star size={32} color="#D1D5DB" fill="#F3F4F6" style={{ marginBottom: 8 }} />
                <Text style={styles.noReviewsTitle}>No Reviews Yet</Text>
                <Text style={styles.noReviewsSubtitle}>
                  This product has not received any reviews yet. Rent it and be the first to share your experience!
                </Text>
              </View>
            )}
          </View>
        </View>
      </ScrollView>

      {/* Non-absolute Flex Footer (cleanly respects SafeAreaView bottom inset!) */}
      <View style={styles.footer}>
        {isOwner ? (
          <View style={[styles.bookBtn, { backgroundColor: "#6B7280" }]}>
            <Text style={styles.bookBtnText} numberOfLines={1}>Your Listed Product</Text>
          </View>
        ) : hasDatesSelected && !isAvailableForDates ? (
          <TouchableOpacity 
            style={[styles.bookBtn, styles.notifyBtn]}
            onPress={handleToggleWishlist}
          >
            <Bell size={18} color="#FFFFFF" style={{ marginRight: 8 }} />
            <Text style={styles.bookBtnText} numberOfLines={1}>
              {inWishlist ? "In Wishlist (Alert Active)" : "Notify Me When Available"}
            </Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity 
            style={styles.bookBtn}
            onPress={handleBooking}
          >
            <Text style={styles.bookBtnText} numberOfLines={1}>
              {!isLoggedIn 
                ? "Sign In to Book" 
                : hasDatesSelected 
                  ? (product.status === "Rented" ? "Advance Book Now" : "Book Now") 
                  : "Book / Select Dates"}
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  header: {
    position: "absolute",
    top: 44,
    left: 16,
    right: 16,
    zIndex: 10,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  backBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "rgba(255,255,255,0.92)",
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 5,
    elevation: 5,
  },
  scrollContent: {
    paddingBottom: 24,
  },
  carouselContainer: {
    height: 360,
    position: "relative",
  },
  mainImage: {
    width: "100%",
    height: "100%",
  },
  badge: {
    position: "absolute",
    top: 68,
    right: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  badgeText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "bold",
  },
  carouselControls: {
    position: "absolute",
    top: "50%",
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 20,
  },
  arrowBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.8)",
    justifyContent: "center",
    alignItems: "center",
  },
  dotsContainer: {
    position: "absolute",
    bottom: 20,
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "center",
    gap: 8,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "rgba(255,255,255,0.5)",
  },
  activeDot: {
    backgroundColor: "#FFFFFF",
    width: 20,
  },
  detailsBox: {
    padding: 24,
    marginTop: -20,
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
  },
  statusBanner: {
    flexDirection: "row",
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 24,
    alignItems: "center",
  },
  statusInfo: {
    flex: 1,
    marginLeft: 12,
  },
  statusTitle: {
    fontSize: 14,
    fontWeight: "bold",
  },
  statusDates: {
    fontSize: 12,
    color: "#4B5563",
    marginTop: 2,
  },
  title: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#111827",
    marginBottom: 10,
  },
  metaRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 20,
  },
  ratingBox: {
    flexDirection: "row",
    alignItems: "center",
  },
  ratingValue: {
    fontSize: 14,
    fontWeight: "bold",
    color: "#111827",
    marginLeft: 4,
  },
  reviewCount: {
    fontSize: 14,
    color: "#6B7280",
    marginLeft: 4,
  },
  locationBox: {
    flexDirection: "row",
    alignItems: "center",
    flexShrink: 1,
  },
  locationText: {
    fontSize: 14,
    color: "#6B7280",
    marginLeft: 4,
    flexShrink: 1,
  },
  priceCard: {
    backgroundColor: "#F5F3FF",
    padding: 20,
    borderRadius: 24,
    marginBottom: 24,
  },
  priceLabel: {
    fontSize: 14,
    color: "#6D28D9",
    marginBottom: 4,
  },
  priceValue: {
    fontSize: 32,
    fontWeight: "bold",
    color: "#7C3AED",
  },
  priceUnit: {
    fontSize: 16,
    color: "#6B7280",
    fontWeight: "normal",
  },
  conditionSection: {
    marginBottom: 24,
  },
  conditionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  conditionTitle: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#111827",
  },
  conditionScore: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#9333EA",
  },
  progressBarBg: {
    height: 8,
    backgroundColor: "#F3F4F6",
    borderRadius: 4,
    overflow: "hidden",
  },
  progressBarFill: {
    height: "100%",
    backgroundColor: "#9333EA",
  },
  descriptionSection: {
    marginBottom: 32,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#111827",
    marginBottom: 12,
  },
  descriptionText: {
    fontSize: 15,
    color: "#4B5563",
    lineHeight: 24,
  },
  ownerCard: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#F9FAFB",
    padding: 16,
    borderRadius: 24,
    marginBottom: 32,
  },
  ownerInfo: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    marginRight: 8,
  },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    marginRight: 12,
  },
  ownerName: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#111827",
  },
  ownerRating: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 4,
  },
  ownerRatingText: {
    fontSize: 12,
    color: "#6B7280",
    marginLeft: 4,
  },
  chatBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#9333EA",
    justifyContent: "center",
    alignItems: "center",
  },
  featuresGrid: {
    flexDirection: "row",
    gap: 16,
  },
  featureItem: {
    flex: 1,
    backgroundColor: "#F9FAFB",
    padding: 16,
    borderRadius: 20,
    alignItems: "center",
  },
  featureLabel: {
    fontSize: 12,
    color: "#6B7280",
    marginTop: 8,
  },
  featureValue: {
    fontSize: 14,
    fontWeight: "bold",
    color: "#111827",
  },
  footer: {
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: "#F3F4F6",
  },
  bookBtn: {
    backgroundColor: "#9333EA",
    height: 54,
    borderRadius: 16,
    paddingHorizontal: 16,
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#9333EA",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 6,
  },
  bookBtnText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "bold",
  },
  disabledBtn: {
    backgroundColor: "#D1D5DB",
    shadowOpacity: 0,
    elevation: 0,
  },
  notifyBtn: {
    backgroundColor: "#7C3AED",
    flexDirection: "row",
  },
  reviewsSection: {
    marginTop: 28,
    borderTopWidth: 1,
    borderTopColor: "#F3F4F6",
    paddingTop: 22,
  },
  reviewsSectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  reviewsSectionTitle: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#111827",
  },
  reviewBadge: {
    backgroundColor: "#F3E8FF",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  reviewBadgeText: {
    color: "#9333EA",
    fontSize: 12,
    fontWeight: "700",
  },
  ratingSummaryCard: {
    backgroundColor: "#F9FAFB",
    borderRadius: 16,
    padding: 18,
    alignItems: "center",
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  bigRatingScore: {
    fontSize: 38,
    fontWeight: "900",
    color: "#111827",
  },
  ratingSubtext: {
    fontSize: 12,
    color: "#6B7280",
    marginTop: 2,
  },
  reviewsList: {
    gap: 12,
  },
  reviewItemCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
    marginBottom: 10,
  },
  reviewItemHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
  },
  reviewerAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#9333EA",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 10,
  },
  reviewerAvatarText: {
    color: "#FFFFFF",
    fontWeight: "bold",
    fontSize: 16,
  },
  reviewerNameRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  reviewerNameText: {
    flex: 1,
    fontSize: 14,
    fontWeight: "700",
    color: "#111827",
  },
  verifiedTag: {
    fontSize: 10,
    fontWeight: "600",
    color: "#16A34A",
    backgroundColor: "#DCFCE7",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  reviewDateText: {
    fontSize: 11,
    color: "#9CA3AF",
    marginTop: 1,
  },
  reviewStarsRow: {
    marginBottom: 8,
  },
  reviewCommentText: {
    fontSize: 13,
    color: "#374151",
    lineHeight: 18,
    backgroundColor: "#F9FAFB",
    padding: 10,
    borderRadius: 8,
    fontStyle: "italic",
  },
  noCommentText: {
    fontSize: 12,
    color: "#9CA3AF",
    fontStyle: "italic",
  },
  noReviewsBox: {
    backgroundColor: "#F9FAFB",
    borderRadius: 16,
    padding: 24,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  noReviewsTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#374151",
    marginBottom: 4,
  },
  noReviewsSubtitle: {
    fontSize: 13,
    color: "#6B7280",
    textAlign: "center",
    lineHeight: 18,
  },
});
