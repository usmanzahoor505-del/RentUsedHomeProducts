import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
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
  Heart,
  Trash2,
  Bell,
  MapPin,
  ShoppingBag,
  Search,
  Plus,
  Calendar,
  Sparkles,
} from "lucide-react-native";
import axios from "axios";
import { API_URL, IMAGE_BASE_URL } from "../utils/api";
import { useUser } from "../context/UserContext";
import { useDateFilter } from "../context/DateFilterContext";
import { format } from "date-fns";
import StarRating from "../Components/StarRating";

export default function WishlistScreen() {
  const navigate = useNavigate();
  const { userId, userCity, isLoggedIn } = useUser();
  const { startDate, hasDatesSelected, getEndDate } = useDateFilter();
  const [wishlist, setWishlist] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [newKeyword, setNewKeyword] = useState("");
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    if (!isLoggedIn || !userId) {
      Alert.alert("Login Required", "Please log in to view your wishlist.");
      navigate("/login");
      return;
    }
    fetchWishlist();
  }, [userId, isLoggedIn]);

  const fetchWishlist = async () => {
    try {
      const res = await axios.get(`${API_URL}/wishlist/my/${userId}`);
      setWishlist(res.data || []);
    } catch (error) {
      console.error("Failed to load wishlist:", error);
      Alert.alert("Error", "Could not load wishlist items.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const handleAddKeyword = async () => {
    const kw = newKeyword.trim();
    if (!kw) {
      Alert.alert("Enter Item Name", "Type an item to watch for (e.g. sofa, laptop, drill).");
      return;
    }
    try {
      setAdding(true);
      const res = await axios.post(`${API_URL}/wishlist/add-keyword`, {
        userId: userId,
        searchKeyword: kw,
        desiredStartDate: hasDatesSelected && startDate ? format(startDate, "yyyy-MM-dd") : null,
        desiredEndDate: hasDatesSelected && getEndDate() ? format(getEndDate(), "yyyy-MM-dd") : null,
        city: userCity && userCity !== "All" && userCity !== "All Cities" ? userCity : null,
        notifyOnAvailable: true,
      });
      setNewKeyword("");
      Alert.alert("❤️ Wishlist Alert Saved", res.data?.message || `Watching for "${kw}".`);
      fetchWishlist();
    } catch (error) {
      console.error("Add keyword wishlist error:", error);
      Alert.alert("Error", error.response?.data?.message || "Could not add wishlist alert.");
    } finally {
      setAdding(false);
    }
  };

  const handleRemove = async (wishlistId) => {
    try {
      await axios.delete(`${API_URL}/wishlist/${wishlistId}`);
      setWishlist((prev) => prev.filter((item) => item.wishlistId !== wishlistId));
    } catch (error) {
      console.error("Failed to remove from wishlist:", error);
      Alert.alert("Error", "Failed to remove item.");
    }
  };

  const resolveImage = (rawUrl) => {
    if (!rawUrl) return "https://images.unsplash.com/photo-1555041469-a586c61ea9bc?auto=format&fit=crop&w=400&q=80";
    return rawUrl.startsWith("/") ? IMAGE_BASE_URL + rawUrl : rawUrl;
  };

  const formatShortDate = (dateStr) => {
    if (!dateStr) return "";
    try {
      return format(new Date(dateStr), "MMM dd");
    } catch {
      return "";
    }
  };

  const renderMatchingProduct = (prod) => {
    const imgUrl = resolveImage(prod.primaryImage);
    return (
      <TouchableOpacity
        key={prod.productId}
        style={styles.matchProductCard}
        onPress={() => navigate(`/product/${prod.productId}`)}
        activeOpacity={0.8}
      >
        <Image source={{ uri: imgUrl }} style={styles.matchImage} />
        <View style={styles.matchInfo}>
          <Text style={styles.matchTitle} numberOfLines={1}>
            {prod.title}
          </Text>
          <Text style={styles.matchPrice}>Rs. {prod.pricePerDay?.toLocaleString()} / day</Text>
          <View style={styles.matchMetaRow}>
            <StarRating rating={prod.avgRating || 0} size={11} showValue={true} />
            <View style={styles.locationBox}>
              <MapPin size={11} color="#9CA3AF" />
              <Text style={styles.metaText} numberOfLines={1}>
                {prod.location || prod.owner?.city || "—"}
              </Text>
            </View>
          </View>
        </View>
        <View style={styles.miniRentBtn}>
          <ShoppingBag size={14} color="#FFFFFF" />
          <Text style={styles.miniRentText}>Rent</Text>
        </View>
      </TouchableOpacity>
    );
  };

  const renderItem = ({ item }) => {
    const matches = item.matchingProducts || [];
    const matchCount = item.matchCount || matches.length;
    const label = item.searchKeyword || item.categoryName || item.product?.title || "Item Alert";
    const hasDates = item.desiredStartDate && item.desiredEndDate;

    return (
      <View style={styles.card}>
        {/* Keyword / Demand Header */}
        <View style={styles.keywordHeader}>
          <View style={styles.keywordIconBox}>
            <Search size={18} color="#9333EA" />
          </View>
          <View style={{ flex: 1, marginRight: 8 }}>
            <Text style={styles.keywordLabel}>Watching for any available:</Text>
            <Text style={styles.keywordTitle}>"{label}"</Text>
            <View style={styles.pillRow}>
              {hasDates && (
                <View style={styles.infoPill}>
                  <Calendar size={11} color="#6B21A8" style={{ marginRight: 4 }} />
                  <Text style={styles.infoPillText}>
                    {formatShortDate(item.desiredStartDate)} - {formatShortDate(item.desiredEndDate)}
                  </Text>
                </View>
              )}
              {item.city && (
                <View style={styles.infoPill}>
                  <MapPin size={11} color="#6B21A8" style={{ marginRight: 3 }} />
                  <Text style={styles.infoPillText}>{item.city}</Text>
                </View>
              )}
            </View>
          </View>
          <TouchableOpacity
            onPress={() => handleRemove(item.wishlistId)}
            style={styles.deleteBtn}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Trash2 size={18} color="#EF4444" />
          </TouchableOpacity>
        </View>

        {/* Status Banner */}
        <View style={styles.badgeRow}>
          {matchCount > 0 ? (
            <View style={[styles.statusBadge, styles.badgeAvailable]}>
              <Sparkles size={13} color="#15803D" style={{ marginRight: 5 }} />
              <Text style={[styles.statusText, styles.textAvailable]}>
                {matchCount} Available {matchCount === 1 ? "Match" : "Matches"} Found!
              </Text>
            </View>
          ) : (
            <View style={[styles.statusBadge, styles.badgeRented]}>
              <Bell size={12} color="#B45309" style={{ marginRight: 5 }} />
              <Text style={[styles.statusText, styles.textRented]}>
                Waiting for Availability
              </Text>
            </View>
          )}
          {item.notifyOnAvailable && (
            <View style={styles.notifyTag}>
              <Bell size={11} color="#9333EA" />
              <Text style={styles.notifyText}>Alerts Active</Text>
            </View>
          )}
        </View>

        {/* Matching Available Products (shows ALL available sofas/items matching the keyword!) */}
        {matchCount > 0 ? (
          <View style={styles.matchesContainer}>
            <Text style={styles.matchesSubtitle}>
              Alerts sent for {matchCount === 1 ? "this available item" : `all ${matchCount} available items`} — tap to book:
            </Text>
            {matches.map(renderMatchingProduct)}
          </View>
        ) : (
          <View style={styles.waitingNotice}>
            <Bell size={14} color="#6B7280" style={{ marginRight: 6 }} />
            <Text style={styles.waitingText}>
              Not available right now. Whenever any "{label}" becomes available (1 or more), you will receive an alert for each one!
            </Text>
          </View>
        )}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.headerBackBtn}
          onPress={() => navigate(-1)}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <ArrowLeft size={22} color="#111827" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>My Wishlist Alerts</Text>
        <View style={styles.headerCountBadge}>
          <Text style={styles.headerCountText}>{wishlist.length}</Text>
        </View>
      </View>

      {/* Quick Add Keyword Alert Bar */}
      <View style={styles.addBarContainer}>
        <View style={styles.addInputBox}>
          <Search size={18} color="#9CA3AF" style={{ marginRight: 8 }} />
          <TextInput
            style={styles.addInput}
            placeholder="Add item alert (e.g. sofa, laptop, drill)..."
            placeholderTextColor="#9CA3AF"
            value={newKeyword}
            onChangeText={setNewKeyword}
            onSubmitEditing={handleAddKeyword}
            returnKeyType="done"
          />
        </View>
        <TouchableOpacity
          style={[styles.addBtn, adding && { opacity: 0.7 }]}
          onPress={handleAddKeyword}
          disabled={adding}
        >
          {adding ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <>
              <Plus size={18} color="#FFFFFF" />
              <Text style={styles.addBtnText}>Add</Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color="#9333EA" />
          <Text style={styles.loadingText}>Checking wishlist matches...</Text>
        </View>
      ) : wishlist.length === 0 ? (
        <View style={styles.emptyState}>
          <View style={styles.emptyIconCircle}>
            <Heart size={44} color="#9333EA" fill="#F3E8FF" />
          </View>
          <Text style={styles.emptyTitle}>No Wishlist Alerts Yet</Text>
          <Text style={styles.emptyDesc}>
            Search for any item you need (like "sofa" or "laptop"). Even if none are available now, add it here and you'll get a notification for EVERY matching item that becomes available!
          </Text>
          <TouchableOpacity
            style={styles.exploreBtn}
            onPress={() => navigate("/home")}
          >
            <Text style={styles.exploreBtnText}>Explore Products</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={wishlist}
          keyExtractor={(item) => item.wishlistId.toString()}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                fetchWishlist();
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
  container: {
    flex: 1,
    backgroundColor: "#F9FAFB",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#F3F4F6",
  },
  headerBackBtn: {
    padding: 6,
    marginRight: 8,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#111827",
    flex: 1,
  },
  headerCountBadge: {
    backgroundColor: "#F3E8FF",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  headerCountText: {
    color: "#9333EA",
    fontWeight: "700",
    fontSize: 13,
  },
  addBarContainer: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#F3F4F6",
    gap: 10,
  },
  addInputBox: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F3F4F6",
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
  },
  addInput: {
    flex: 1,
    fontSize: 14,
    color: "#111827",
    paddingVertical: 0,
  },
  addBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#9333EA",
    paddingHorizontal: 14,
    height: 44,
    borderRadius: 12,
    gap: 4,
  },
  addBtnText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 14,
  },
  centered: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  loadingText: {
    marginTop: 12,
    color: "#6B7280",
    fontSize: 14,
  },
  listContent: {
    padding: 16,
    paddingBottom: 36,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    marginBottom: 16,
    padding: 14,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 3,
    borderWidth: 1,
    borderColor: "#F3F4F6",
  },
  keywordHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: 10,
  },
  keywordIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "#F3E8FF",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  keywordLabel: {
    fontSize: 11,
    color: "#6B7280",
    fontWeight: "500",
  },
  keywordTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: "#111827",
    marginTop: 1,
  },
  pillRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 6,
  },
  infoPill: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FAF5FF",
    borderWidth: 1,
    borderColor: "#E9D5FF",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  infoPillText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#6B21A8",
  },
  deleteBtn: {
    padding: 6,
  },
  badgeRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 10,
  },
  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
  },
  badgeAvailable: {
    backgroundColor: "#DCFCE7",
  },
  badgeRented: {
    backgroundColor: "#FEF3C7",
  },
  statusText: {
    fontSize: 12,
    fontWeight: "700",
  },
  textAvailable: {
    color: "#15803D",
  },
  textRented: {
    color: "#B45309",
  },
  notifyTag: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F3E8FF",
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 10,
    gap: 4,
  },
  notifyText: {
    fontSize: 11,
    color: "#9333EA",
    fontWeight: "600",
  },
  matchesContainer: {
    borderTopWidth: 1,
    borderTopColor: "#F3F4F6",
    paddingTop: 10,
  },
  matchesSubtitle: {
    fontSize: 12,
    color: "#059669",
    fontWeight: "600",
    marginBottom: 8,
  },
  matchProductCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F9FAFB",
    borderRadius: 12,
    padding: 8,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  matchImage: {
    width: 58,
    height: 58,
    borderRadius: 10,
    backgroundColor: "#E5E7EB",
  },
  matchInfo: {
    flex: 1,
    marginLeft: 10,
    marginRight: 8,
  },
  matchTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#111827",
  },
  matchPrice: {
    fontSize: 13,
    fontWeight: "700",
    color: "#9333EA",
    marginTop: 2,
  },
  matchMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 3,
    gap: 8,
  },
  locationBox: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  metaText: {
    flex: 1,
    fontSize: 11,
    color: "#6B7280",
    marginLeft: 3,
  },
  miniRentBtn: {
    backgroundColor: "#9333EA",
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    gap: 4,
  },
  miniRentText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
  waitingNotice: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F9FAFB",
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: "#F3F4F6",
  },
  waitingText: {
    fontSize: 12,
    color: "#6B7280",
    flex: 1,
    lineHeight: 17,
  },
  emptyState: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 32,
  },
  emptyIconCircle: {
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: "#F3E8FF",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 18,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#111827",
    marginBottom: 8,
  },
  emptyDesc: {
    fontSize: 14,
    color: "#6B7280",
    textAlign: "center",
    lineHeight: 20,
    marginBottom: 24,
  },
  exploreBtn: {
    backgroundColor: "#9333EA",
    paddingHorizontal: 28,
    paddingVertical: 13,
    borderRadius: 12,
  },
  exploreBtnText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 15,
  },
});
