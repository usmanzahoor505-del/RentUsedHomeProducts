import React, { useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  TextInput,
  Dimensions,
  Alert,
  Switch,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useNavigate, useParams } from "react-router";
import { ArrowLeft, Calendar as CalendarIcon, Clock, CreditCard, ChevronDown, Truck, MapPin, ShieldCheck, Repeat, Sparkles, Check, Navigation, Star, Package, Users, Send } from "lucide-react-native";
import DatePicker from "react-native-date-picker";
import { format } from "date-fns";
import { useDateFilter } from "../context/DateFilterContext";
import { useUser } from "../context/UserContext";
import axios from "axios";
import { API_URL } from "../utils/api";
import {
  PAKISTANI_CITIES_COORDS,
  fetchUserCurrentLocation,
  getCityCoords,
  calculateDistanceKm,
  reverseGeocodeAddress,
} from "../utils/locationUtils";
import LocationMapPicker from "../Components/LocationMapPicker";

const { width } = Dimensions.get("window");

export default function BookingScreen() {
  const navigate = useNavigate();
  const { id } = useParams();
  
  const { 
    startDate: contextStartDate, 
    numberOfDays: contextNumberOfDays, 
    setStartDate: setContextStartDate, 
    setNumberOfDays: setContextNumberOfDays,
  } = useDateFilter();
  
  const [startDate, setStartDate] = useState(contextStartDate || new Date());
  const [numberOfDays, setNumberOfDays] = useState(contextNumberOfDays || 1);
  const [open, setOpen] = useState(false);
  
  const { userId, userCity } = useUser();
  const [product, setProduct] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isAvailable, setIsAvailable] = useState(true);
  const [isCheckingAvailability, setIsCheckingAvailability] = useState(false);
  const [availabilityMessage, setAvailabilityMessage] = useState("");

  // Delivery Option & Nearby Couriers State (Ride-Style Pickup & Dropoff Both on Map + Live User GPS!)
  const [deliveryOption, setDeliveryOption] = useState("CourierDelivery"); // "CourierDelivery" or "SelfPickup"
  const [pickupAddress, setPickupAddress] = useState("");
  const [pickupLat, setPickupLat] = useState(null);
  const [pickupLng, setPickupLng] = useState(null);
  const [showPickupMap, setShowPickupMap] = useState(false);

  const [deliveryAddress, setDeliveryAddress] = useState(userCity ? `${userCity}, Pakistan` : "Rawalpindi, Pakistan");
  const [userGpsLat, setUserGpsLat] = useState(null);
  const [userGpsLng, setUserGpsLng] = useState(null);
  const [showDropoffMap, setShowDropoffMap] = useState(false);

  // User's Own Live Device GPS (used to show every delivery rider's distance from the user!)
  const [deviceGpsLat, setDeviceGpsLat] = useState(null);
  const [deviceGpsLng, setDeviceGpsLng] = useState(null);
  const [gpsSourceLabel, setGpsSourceLabel] = useState("Detecting GPS...");

  const [bookedForOther, setBookedForOther] = useState(false);
  const [recipientName, setRecipientName] = useState("");
  const [recipientPhone, setRecipientPhone] = useState("");
  const [nearbyCouriers, setNearbyCouriers] = useState([]);
  const [selectedCourierIds, setSelectedCourierIds] = useState([]);
  const [loadingCouriers, setLoadingCouriers] = useState(false);
  const [locatingDropoffGps, setLocatingDropoffGps] = useState(false);

  const resolveProductCity = (prod) => {
    if (prod?.owner?.city && prod.owner.city.trim()) {
      return prod.owner.city.trim();
    }
    if (prod?.location) {
      const lower = prod.location.toLowerCase();
      for (const [key, val] of Object.entries(PAKISTANI_CITIES_COORDS)) {
        if (lower.includes(key)) return val.name;
      }
    }
    return userCity || "Rawalpindi";
  };

  const productCity = resolveProductCity(product);

  const handleUseMyGpsForDropoff = async () => {
    try {
      setLocatingDropoffGps(true);
      const liveLoc = await fetchUserCurrentLocation(userCity || productCity);
      const lat = liveLoc?.latitude || getCityCoords(userCity || productCity).latitude;
      const lng = liveLoc?.longitude || getCityCoords(userCity || productCity).longitude;
      setDeviceGpsLat(lat);
      setDeviceGpsLng(lng);
      setUserGpsLat(lat);
      setUserGpsLng(lng);
      setGpsSourceLabel(liveLoc?.source === "gps" ? "Live GPS" : "GPS / Network");
      const fullAddr = await reverseGeocodeAddress(lat, lng, liveLoc?.city || userCity || productCity);
      setDeliveryAddress(fullAddr);
    } catch (err) {
      console.warn("Dropoff My GPS failed:", err?.message);
    } finally {
      setLocatingDropoffGps(false);
    }
  };

  const loadNearbyCouriersWithGps = async (customPickupLat, customPickupLng, customCity) => {
    try {
      setLoadingCouriers(true);

      // 1. Capture User's Live Device GPS
      let uLat = deviceGpsLat;
      let uLng = deviceGpsLng;
      if (!uLat || !uLng) {
        const liveLoc = await fetchUserCurrentLocation(userCity || "Rawalpindi");
        uLat = liveLoc?.latitude || getCityCoords(userCity || "Rawalpindi").latitude;
        uLng = liveLoc?.longitude || getCityCoords(userCity || "Rawalpindi").longitude;
        setDeviceGpsLat(uLat);
        setDeviceGpsLng(uLng);
        setGpsSourceLabel(
          liveLoc?.source === "gps"
            ? "Live GPS"
            : liveLoc?.source === "network_gps"
              ? "GPS / Network"
              : `${userCity || "Rawalpindi"} GPS`
        );
      }

      // 2. Strictly pass PRODUCT'S city and pickup coordinates so only product-city couriers return (nearest first)
      const targetCity = customCity || resolveProductCity(product);
      const cityFallback = getCityCoords(targetCity);
      const pLat = customPickupLat || pickupLat || product?.latitude || cityFallback.latitude;
      const pLng = customPickupLng || pickupLng || product?.longitude || cityFallback.longitude;

      if (!userGpsLat || !userGpsLng) {
        setUserGpsLat(uLat);
        setUserGpsLng(uLng);
      }

      const res = await axios.get(
        `${API_URL}/deliveries/couriers/nearby?lat=${pLat}&lng=${pLng}&userLat=${uLat}&userLng=${uLng}&city=${encodeURIComponent(targetCity)}`
      );
      const list = (res.data || []).filter((c) => c.userId !== userId);
      setNearbyCouriers(list);
      if (list.length > 0) {
        setSelectedCourierIds((prev) => {
          const stillValid = prev.filter((cid) => list.some((c) => c.userId === cid));
          return stillValid.length > 0 ? stillValid : [list[0].userId];
        });
      } else {
        setSelectedCourierIds([]);
      }
    } catch (err) {
      console.warn("Failed fetching nearby couriers:", err?.message);
    } finally {
      setLoadingCouriers(false);
    }
  };

  React.useEffect(() => {
    if (deliveryOption === "CourierDelivery" && product) {
      const pCity = resolveProductCity(product);
      const fallback = getCityCoords(pCity);
      loadNearbyCouriersWithGps(
        pickupLat || product.latitude || fallback.latitude,
        pickupLng || product.longitude || fallback.longitude,
        pCity
      );
    }
  }, [deliveryOption, product?.productId]);

  const toggleCourierSelection = (courierId) => {
    setSelectedCourierIds((prev) =>
      prev.includes(courierId)
        ? prev.filter((cid) => cid !== courierId)
        : [...prev, courierId]
    );
  };

  const selectAllCouriers = () => {
    if (selectedCourierIds.length === nearbyCouriers.length) {
      setSelectedCourierIds([]);
    } else {
      setSelectedCourierIds(nearbyCouriers.map((c) => c.userId));
    }
  };

  // Recurring Booking State (SameDay / Daily / Weekly / Monthly + Date & Time + Bundle)
  const [isRecurring, setIsRecurring] = useState(false);
  const [recurringDay, setRecurringDay] = useState((startDate || new Date()).getDay());
  const [recurringFrequency, setRecurringFrequency] = useState("Weekly"); // SameDay | Daily | Weekly | Monthly
  const [recurringDateTime, setRecurringDateTime] = useState(() => {
    const base = startDate ? new Date(startDate) : new Date();
    const now = new Date();
    base.setHours(now.getHours(), now.getMinutes(), 0, 0);
    return base;
  });
  const [openRecurringPicker, setOpenRecurringPicker] = useState(false);
  const [totalOccurrences, setTotalOccurrences] = useState(4); // 2-12
  const [autoFallbackEnabled, setAutoFallbackEnabled] = useState(true);
  const [bundleName, setBundleName] = useState("");
  const [preferSameOwnerBundle, setPreferSameOwnerBundle] = useState(true);
  const [ownerOtherProducts, setOwnerOtherProducts] = useState([]);
  const [selectedBundleProductIds, setSelectedBundleProductIds] = useState([]);
  const [loadingOwnerItems, setLoadingOwnerItems] = useState(false);

  const FREQUENCY_OPTIONS = [
    { value: "SameDay", label: "Same Day" },
    { value: "Daily", label: "Date / Daily" },
    { value: "Weekly", label: "Weekly" },
    { value: "Monthly", label: "Monthly" },
  ];

  React.useEffect(() => {
    const ownerId = product?.owner?.userId || product?.userId || product?.ownerId;
    if (!isRecurring || !ownerId || !product?.productId) return;
    let cancelled = false;
    const loadOwnerItems = async () => {
      try {
        setLoadingOwnerItems(true);
        const res = await axios.get(
          `${API_URL}/recurring/owner-products/${ownerId}?excludeProductId=${product.productId}`
        );
        if (!cancelled) {
          setOwnerOtherProducts(res.data || []);
        }
      } catch (err) {
        console.warn("Could not load owner's other items for bundle:", err?.message);
      } finally {
        if (!cancelled) setLoadingOwnerItems(false);
      }
    };
    loadOwnerItems();
    return () => {
      cancelled = true;
    };
  }, [isRecurring, product?.productId]);

  const toggleBundleItem = (pid) => {
    setSelectedBundleProductIds((prev) =>
      prev.includes(pid) ? prev.filter((x) => x !== pid) : [...prev, pid]
    );
  };

  const DAY_OPTIONS = [
    { value: 0, short: "Sun" },
    { value: 1, short: "Mon" },
    { value: 2, short: "Tue" },
    { value: 3, short: "Wed" },
    { value: 4, short: "Thu" },
    { value: 5, short: "Fri" },
    { value: 6, short: "Sat" },
  ];

  React.useEffect(() => {
    const fetchProduct = async () => {
      try {
        const res = await axios.get(`${API_URL}/products/${id}`);
        const p = res.data;
        setProduct(p);
        if (p) {
          const pCity = p.owner?.city || userCity || "Rawalpindi";
          const fallbackCoords = getCityCoords(pCity);
          setPickupAddress(p.location || `${pCity}, Pakistan`);
          setPickupLat(p.latitude || fallbackCoords.latitude);
          setPickupLng(p.longitude || fallbackCoords.longitude);
        }
      } catch (error) {
        console.error("Failed to fetch product", error);
      } finally {
        setIsLoading(false);
      }
    };
    if (id) fetchProduct();
  }, [id]);

  const checkDateAvailability = async (sDate, nDays) => {
    if (!id || !sDate) return;
    try {
      setIsCheckingAvailability(true);
      const eDate = new Date(sDate);
      eDate.setDate(eDate.getDate() + nDays - 1);

      const formattedStart = format(sDate, 'yyyy-MM-dd');
      const formattedEnd = format(eDate, 'yyyy-MM-dd');
      const res = await axios.get(`${API_URL}/rental/availability/${id}?startDate=${formattedStart}&endDate=${formattedEnd}`);
      setIsAvailable(res.data.available);
      setAvailabilityMessage(res.data.message || (res.data.available ? "Product is available for selected dates!" : "Product is already booked for these dates!"));
    } catch (error) {
      console.error("Availability check failed:", error);
    } finally {
      setIsCheckingAvailability(false);
    }
  };

  React.useEffect(() => {
    if (id && startDate && numberOfDays > 0) {
      checkDateAvailability(startDate, numberOfDays);
    }
  }, [id, startDate, numberOfDays]);

  const productPrice = product?.pricePerDay || 0;
  const extraBundleDailyTotal = isRecurring
    ? ownerOtherProducts
        .filter((p) => selectedBundleProductIds.includes(p.productId))
        .reduce((sum, p) => sum + (p.pricePerDay || 0), 0)
    : 0;
  const effectiveDailyRate = productPrice + extraBundleDailyTotal;

  const calculateTotal = () => {
    if (startDate && numberOfDays > 0) {
      const subtotal = numberOfDays * effectiveDailyRate;
      const serviceFee = subtotal * 0.1;
      const deliveryFee = deliveryOption === "CourierDelivery" ? 250 : 0;
      const total = subtotal + serviceFee + deliveryFee;
      return {
        days: numberOfDays,
        subtotal,
        serviceFee,
        deliveryFee,
        total,
      };
    }
    return { days: 0, subtotal: 0, serviceFee: 0, deliveryFee: 0, total: 0 };
  };

  const totals = calculateTotal();

  const handleDateUpdate = (newStartDate, newNumberOfDays) => {
    const sDate = newStartDate !== undefined ? newStartDate : startDate;
    const days = newNumberOfDays !== undefined ? Math.max(1, parseInt(newNumberOfDays) || 1) : numberOfDays;

    if (newStartDate !== undefined) {
      setStartDate(newStartDate);
      setContextStartDate(newStartDate);
    }
    if (newNumberOfDays !== undefined) {
      setNumberOfDays(days);
      setContextNumberOfDays(days);
    }
  };

  const getCalculatedEndDate = () => {
    if (!startDate) return undefined;
    const endDate = new Date(startDate);
    endDate.setDate(endDate.getDate() + numberOfDays - 1);
    return endDate;
  };

  const handleBookingSubmit = async () => {
    if (!product || !userId) {
      console.log("Missing product or userId:", { product: !!product, userId: !!userId });
      return;
    }

    // If Recurring Schedule is ON, create Recurring Booking (SameDay / Daily / Weekly / Monthly + Date & Time + Bundle)
    if (isRecurring) {
      try {
        setIsSubmitting(true);
        const isDelivery = deliveryOption === "CourierDelivery";
        const allBundleIds = [product.productId, ...selectedBundleProductIds];
        const targetDateObj = recurringFrequency === "SameDay" ? new Date() : recurringDateTime;
        const formattedFirstOccurrence = `${format(targetDateObj, "yyyy-MM-dd")}T${format(recurringDateTime, "HH:mm:00")}`;
        const resolvedDayOfWeek =
          recurringFrequency === "Weekly" ? recurringDay : targetDateObj.getDay();

        const recPayload = {
          RenterId: userId,
          ProductId: product.productId,
          ProductIds: allBundleIds,
          BundleName: bundleName.trim() || null,
          PreferSameOwnerBundle: preferSameOwnerBundle,
          DayOfWeek: resolvedDayOfWeek,
          Frequency: recurringFrequency,
          DurationDays: numberOfDays,
          TotalOccurrences: Math.max(2, Math.min(12, totalOccurrences)),
          FirstOccurrenceDate: formattedFirstOccurrence,
          DeliveryOption: deliveryOption,
          DeliveryAddress: isDelivery ? deliveryAddress : null,
          DeliveryFee: isDelivery ? 250 : 0,
          AutoFallbackEnabled: autoFallbackEnabled,
          ProcessFirstImmediately: true,
        };
        const res = await axios.post(`${API_URL}/recurring`, recPayload);
        const firstOcc = res.data?.firstOccurrence;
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
          return;
        }
        Alert.alert(
          allBundleIds.length > 1
            ? `${allBundleIds.length}-Item Recurring Bundle Started!`
            : "Recurring Schedule Started!",
          firstOcc?.message || res.data?.message || "Recurring booking schedule created!",
          [
            {
              text: "View Recurring Schedules",
              onPress: () => navigate("/recurring-bookings"),
            },
          ]
        );
      } catch (error) {
        console.error("Recurring booking error:", error);
        Alert.alert("Recurring Failed", error.response?.data?.message || "Could not create recurring schedule.");
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (!isAvailable) {
      Alert.alert("Dates Unavailable", availabilityMessage || "The product is already booked for the selected dates. Please pick another date.");
      return;
    }
    try {
      setIsSubmitting(true);
      const isDelivery = deliveryOption === "CourierDelivery";
      if (isDelivery && nearbyCouriers.length > 0 && selectedCourierIds.length === 0) {
        Alert.alert(
          "Select Delivery Partner",
          "Please select at least one nearby delivery service to send your request to."
        );
        setIsSubmitting(false);
        return;
      }
      if (isDelivery && bookedForOther && (!recipientName.trim() || !recipientPhone.trim())) {
        Alert.alert(
          "Recipient Info Required",
          "Please enter your family member / recipient's name and phone number for dropoff."
        );
        setIsSubmitting(false);
        return;
      }
      const payload = {
        ProductId: product.productId,
        OwnerId: product.owner?.userId || product.userId || product.ownerId,
        RenterId: userId,
        StartDate: format(startDate, 'yyyy-MM-dd'),
        EndDate: format(getCalculatedEndDate(), 'yyyy-MM-dd'),
        DeliveryOption: deliveryOption,
        PickupAddress: pickupAddress.trim() || product.location || `${product.owner?.city || "Rawalpindi"}, Pakistan`,
        PickupLat: pickupLat || product.latitude || null,
        PickupLng: pickupLng || product.longitude || null,
        DeliveryAddress: isDelivery ? deliveryAddress : null,
        DeliveryLat: isDelivery ? userGpsLat : null,
        DeliveryLng: isDelivery ? userGpsLng : null,
        DeliveryFee: isDelivery ? 250 : 0,
        RequestedCourierIds: isDelivery ? selectedCourierIds : [],
        BookedForOther: isDelivery ? bookedForOther : false,
        RecipientName: isDelivery && bookedForOther ? recipientName.trim() : null,
        RecipientPhone: isDelivery && bookedForOther ? recipientPhone.trim() : null,
      };
      
      console.log("Sending Payload:", payload);
      const res = await axios.post(`${API_URL}/rental`, payload);
      navigate("/booking-confirmation/" + res.data.rentalId);
    } catch (error) {
      console.error(error);
      Alert.alert("Booking Failed", error.response?.data?.message || "Booking failed");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <SafeAreaView style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color="#9333EA" />
        <Text style={{ marginTop: 10, color: "#6B7280" }}>Loading product details...</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigate(-1)}>
          <ArrowLeft size={24} color="#111827" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Advanced Booking</Text>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.scrollContent}
      >
        {/* Date Selection Card */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Select Rental Period</Text>

          {/* Start Date */}
          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>Start Date</Text>
            <TouchableOpacity 
              onPress={() => setOpen(true)}
              style={styles.datePickerBtn}
            >
              <View style={styles.innerPicker}>
                <CalendarIcon size={20} color="#9333EA" style={{ marginRight: 10 }} />
                <Text style={styles.dateText}>
                  {startDate ? format(startDate, "PPP") : "Select start date"}
                </Text>
              </View>
              <ChevronDown size={20} color="#9CA3AF" />
            </TouchableOpacity>

            <DatePicker
              modal
              open={open}
              date={startDate || new Date()}
              mode="date"
              minimumDate={new Date()}
              onConfirm={(date) => {
                setOpen(false);
                handleDateUpdate(date, numberOfDays);
              }}
              onCancel={() => {
                setOpen(false);
              }}
            />
          </View>

          {/* Number of Days */}
          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>Number of Days</Text>
            <View style={styles.numberInputBox}>
              <TextInput
                keyboardType="numeric"
                value={numberOfDays.toString()}
                onChangeText={(text) => handleDateUpdate(startDate, text)}
                style={styles.numberInput}
              />
              <Text style={styles.inputUnit}>Day(s)</Text>
            </View>
          </View>

          {/* End Date */}
          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>End Date (Calculated)</Text>
            <View style={styles.disabledDateBox}>
              <CalendarIcon size={20} color="#9CA3AF" style={{ marginRight: 10 }} />
              <Text style={styles.disabledDateText}>
                {getCalculatedEndDate() ? format(getCalculatedEndDate(), "PPP") : "Auto-calculated"}
              </Text>
            </View>
            <Text style={styles.hintText}>Automatically calculated based on your rental days.</Text>
          </View>
        </View>

        {/* Status Alert */}
        <View style={[
          styles.statusBox, 
          !isAvailable && { backgroundColor: "#FEF2F2", borderColor: "#FCA5A5" }
        ]}>
          <View style={[styles.greenCheck, !isAvailable && { backgroundColor: "#EF4444" }]} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.statusTitle, !isAvailable && { color: "#991B1B" }]}>
              {isCheckingAvailability 
                ? "Checking date availability..." 
                : isAvailable 
                  ? "Available for Selected Dates" 
                  : "Unavailable for Selected Dates"}
            </Text>
            <Text style={[styles.statusDesc, !isAvailable && { color: "#DC2626" }]}>
              {isCheckingAvailability
                ? "Verifying rental schedules..."
                : isAvailable
                  ? (numberOfDays === 1 
                      ? `1 Day Rental on ${format(startDate, "MMM dd, yyyy")}. Advance booking supported!`
                      : `${numberOfDays} Days Rental (${format(startDate, "MMM dd")} - ${format(getCalculatedEndDate(), "MMM dd")}). Advance booking supported!`)
                  : (availabilityMessage || "This item is already rented or reserved during these dates. Please choose different dates.")}
            </Text>
          </View>
        </View>

        {/* Delivery Method Selector */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Delivery Method</Text>

          <View style={styles.deliveryOptionsRow}>
            {/* Courier Delivery */}
            <TouchableOpacity
              style={[
                styles.deliveryOptionCard,
                deliveryOption === "CourierDelivery" && styles.deliveryOptionCardActive,
              ]}
              onPress={() => setDeliveryOption("CourierDelivery")}
              activeOpacity={0.8}
            >
              <View style={styles.deliveryCardHeader}>
                <View style={[styles.deliveryIconBox, deliveryOption === "CourierDelivery" && styles.deliveryIconBoxActive]}>
                  <Truck size={20} color={deliveryOption === "CourierDelivery" ? "#FFFFFF" : "#9333EA"} />
                </View>
                <View style={styles.deliveryFeeBadge}>
                  <Text style={styles.deliveryFeeText}>+ Rs. 250</Text>
                </View>
              </View>
              <Text style={styles.deliveryOptionTitle}>Courier Delivery</Text>
              <Text style={styles.deliveryOptionSubtitle}>
                Live GPS rider tracking & photo condition check
              </Text>
            </TouchableOpacity>

            {/* Self Pickup */}
            <TouchableOpacity
              style={[
                styles.deliveryOptionCard,
                deliveryOption === "SelfPickup" && styles.deliveryOptionCardActive,
              ]}
              onPress={() => setDeliveryOption("SelfPickup")}
              activeOpacity={0.8}
            >
              <View style={styles.deliveryCardHeader}>
                <View style={[styles.deliveryIconBox, deliveryOption === "SelfPickup" && styles.deliveryIconBoxActive]}>
                  <MapPin size={20} color={deliveryOption === "SelfPickup" ? "#FFFFFF" : "#6B7280"} />
                </View>
                <View style={[styles.deliveryFeeBadge, { backgroundColor: "#DCFCE7" }]}>
                  <Text style={[styles.deliveryFeeText, { color: "#15803D" }]}>Free</Text>
                </View>
              </View>
              <Text style={styles.deliveryOptionTitle}>Self-Pickup</Text>
              <Text style={styles.deliveryOptionSubtitle}>
                Pick up directly from owner in {product?.location || "item location"}
              </Text>
            </TouchableOpacity>
          </View>

          {deliveryOption === "CourierDelivery" && (
            <View style={styles.deliveryAddressContainer}>
              {/* Ride-Style Pickup & Dropoff Location Card — BOTH Selectable on Map! */}
              <View style={{ backgroundColor: "#FAF5FF", borderWidth: 1, borderColor: "#E9D5FF", borderRadius: 14, padding: 12, marginBottom: 12 }}>
                <Text style={{ fontSize: 12, fontWeight: "800", color: "#581C87", marginBottom: 10 }}>
                  📍 Ride-Style Pickup & Dropoff (Select Both on Map)
                </Text>

                {/* PICKUP LOCATION (Editable + Pin Pickup on Map!) */}
                <View style={{ flexDirection: "row", alignItems: "flex-start", marginBottom: 12 }}>
                  <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: "#9333EA", marginRight: 8, marginTop: 7 }} />
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 6, gap: 8 }}>
                      <Text style={{ fontSize: 10, fontWeight: "800", color: "#6B21A8", flex: 1 }}>
                        PICKUP LOCATION
                      </Text>
                      <TouchableOpacity
                        style={{ flexDirection: "row", alignItems: "center", backgroundColor: "#9333EA", paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 }}
                        onPress={() => setShowPickupMap(true)}
                      >
                        <MapPin size={12} color="#FFFFFF" style={{ marginRight: 4 }} />
                        <Text style={{ color: "#FFFFFF", fontSize: 11, fontWeight: "700" }}>Select on Map</Text>
                      </TouchableOpacity>
                    </View>
                    <TextInput
                      style={styles.deliveryAddressInput}
                      placeholder="Select or type pickup location..."
                      value={pickupAddress}
                      onChangeText={setPickupAddress}
                      placeholderTextColor="#9CA3AF"
                    />
                    {pickupLat && pickupLng && (
                      <Text style={{ fontSize: 10, color: "#7C3AED", marginTop: 4 }}>
                        📌 Pickup GPS: {Number(pickupLat).toFixed(4)}, {Number(pickupLng).toFixed(4)}
                      </Text>
                    )}
                  </View>
                </View>

                {/* DROPOFF LOCATION (Editable + My GPS + Pin Dropoff on Map!) */}
                <View style={{ flexDirection: "row", alignItems: "flex-start", marginBottom: 12 }}>
                  <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: "#F97316", marginRight: 8, marginTop: 7 }} />
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 6, gap: 6 }}>
                      <Text style={{ fontSize: 10, fontWeight: "800", color: "#C2410C", flex: 1 }} numberOfLines={1}>
                        DROPOFF LOCATION
                      </Text>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                        <TouchableOpacity
                          style={{ flexDirection: "row", alignItems: "center", backgroundColor: "#2563EB", paddingHorizontal: 8, paddingVertical: 5, borderRadius: 8 }}
                          onPress={handleUseMyGpsForDropoff}
                          disabled={locatingDropoffGps}
                        >
                          {locatingDropoffGps ? (
                            <ActivityIndicator size="small" color="#FFFFFF" />
                          ) : (
                            <>
                              <Navigation size={11} color="#FFFFFF" style={{ marginRight: 3 }} />
                              <Text style={{ color: "#FFFFFF", fontSize: 11, fontWeight: "700" }}>My GPS</Text>
                            </>
                          )}
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={{ flexDirection: "row", alignItems: "center", backgroundColor: "#EA580C", paddingHorizontal: 9, paddingVertical: 5, borderRadius: 8 }}
                          onPress={() => setShowDropoffMap(true)}
                        >
                          <MapPin size={12} color="#FFFFFF" style={{ marginRight: 4 }} />
                          <Text style={{ color: "#FFFFFF", fontSize: 11, fontWeight: "700" }}>Pin on Map</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                    <TextInput
                      style={styles.deliveryAddressInput}
                      placeholder="e.g. House #12, Bahria Town, Rawalpindi..."
                      value={deliveryAddress}
                      onChangeText={setDeliveryAddress}
                      placeholderTextColor="#9CA3AF"
                    />
                    {userGpsLat && userGpsLng && (
                      <Text style={{ fontSize: 10, color: "#EA580C", marginTop: 4 }}>
                        📌 Dropoff GPS: {Number(userGpsLat).toFixed(4)}, {Number(userGpsLng).toFixed(4)}
                      </Text>
                    )}
                  </View>
                </View>

                {/* Live Trip Distance Bar */}
                {pickupLat && pickupLng && userGpsLat && userGpsLng && (
                  <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: "#DCFCE7", paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10 }}>
                    <Text style={{ fontSize: 11, fontWeight: "700", color: "#15803D" }}>
                      🛣️ Pickup → Dropoff Trip Distance
                    </Text>
                    <Text style={{ fontSize: 12, fontWeight: "800", color: "#15803D" }}>
                      {calculateDistanceKm(pickupLat, pickupLng, userGpsLat, userGpsLng) ?? 0} km
                    </Text>
                  </View>
                )}

                {/* Book for Family / Someone Else Toggle */}
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: "#E9D5FF" }}>
                  <View style={{ flex: 1, marginRight: 8 }}>
                    <Text style={{ fontSize: 12, fontWeight: "700", color: "#111827" }}>
                      Booking for Family / Someone Else?
                    </Text>
                    <Text style={{ fontSize: 11, color: "#6B7280" }}>
                      e.g. You're in Lahore & ordering for family in Rawalpindi
                    </Text>
                  </View>
                  <Switch
                    value={bookedForOther}
                    onValueChange={setBookedForOther}
                    trackColor={{ false: "#D1D5DB", true: "#C084FC" }}
                    thumbColor={bookedForOther ? "#9333EA" : "#F9FAFB"}
                  />
                </View>

                {bookedForOther && (
                  <View style={{ marginTop: 10, gap: 8 }}>
                    <TextInput
                      style={styles.deliveryAddressInput}
                      placeholder="Family / Recipient Name (e.g. Haji Zahoor)"
                      value={recipientName}
                      onChangeText={setRecipientName}
                      placeholderTextColor="#9CA3AF"
                    />
                    <TextInput
                      style={styles.deliveryAddressInput}
                      placeholder="Recipient Phone (e.g. 0300-1122334)"
                      value={recipientPhone}
                      onChangeText={setRecipientPhone}
                      keyboardType="phone-pad"
                      placeholderTextColor="#9CA3AF"
                    />
                  </View>
                )}
              </View>

              {/* Nearby Delivery Service Users List (Product-City Only, Sorted Nearest First!) */}
              <View style={styles.courierListHeader}>
                <View style={{ flexDirection: "row", alignItems: "center", flex: 1, marginRight: 8 }}>
                  <Navigation size={14} color="#9333EA" style={{ marginRight: 6 }} />
                  <Text style={styles.courierListTitle} numberOfLines={1}>
                    {productCity} Delivery Services ({nearbyCouriers.length})
                  </Text>
                </View>
                {nearbyCouriers.length > 1 && (
                  <TouchableOpacity onPress={selectAllCouriers}>
                    <Text style={styles.selectAllText}>
                      {selectedCourierIds.length === nearbyCouriers.length ? "Clear All" : "Send to All"}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>

              {/* User Live GPS Status Strip */}
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: "#EFF6FF", borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6, marginBottom: 8 }}>
                <Text style={{ fontSize: 11, color: "#1D4ED8", fontWeight: "600", flex: 1 }}>
                  📡 {gpsSourceLabel}
                  {deviceGpsLat && deviceGpsLng
                    ? ` (${Number(deviceGpsLat).toFixed(3)}, ${Number(deviceGpsLng).toFixed(3)})`
                    : ""}
                </Text>
                <TouchableOpacity
                  onPress={async () => {
                    const fresh = await fetchUserCurrentLocation(userCity || productCity);
                    if (fresh) {
                      setDeviceGpsLat(fresh.latitude);
                      setDeviceGpsLng(fresh.longitude);
                      setGpsSourceLabel(fresh.source === "gps" ? "Live GPS" : "GPS Refreshed");
                      loadNearbyCouriersWithGps(pickupLat, pickupLng, productCity);
                    }
                  }}
                >
                  <Text style={{ fontSize: 11, fontWeight: "700", color: "#2563EB" }}>Refresh GPS</Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.courierHelperText}>
                Showing couriers in <Text style={{ fontWeight: "700", color: "#111827" }}>{productCity}</Text>, sorted nearest to pickup first. Tap <Text style={{ fontWeight: "700", color: "#7C3AED" }}>Send</Text> on 1 or more riders.
              </Text>

              {loadingCouriers ? (
                <View style={{ paddingVertical: 14, alignItems: "center" }}>
                  <ActivityIndicator size="small" color="#9333EA" />
                  <Text style={{ fontSize: 11, color: "#6B7280", marginTop: 4 }}>
                    Finding nearest couriers in {productCity}...
                  </Text>
                </View>
              ) : nearbyCouriers.length === 0 ? (
                <Text style={{ fontSize: 12, color: "#9CA3AF", fontStyle: "italic", paddingVertical: 8 }}>
                  No delivery partners registered in {productCity} yet.
                </Text>
              ) : (
                nearbyCouriers.map((c, idx) => {
                  const isSelected = selectedCourierIds.includes(c.userId);
                  const isNearest = idx === 0;
                  const distFromPickup =
                    pickupLat && pickupLng && c.latitude && c.longitude
                      ? calculateDistanceKm(pickupLat, pickupLng, c.latitude, c.longitude)
                      : c.distanceKm;
                  const distFromUser =
                    deviceGpsLat && deviceGpsLng && c.latitude && c.longitude
                      ? calculateDistanceKm(deviceGpsLat, deviceGpsLng, c.latitude, c.longitude)
                      : c.distanceFromUserKm;

                  return (
                    <View
                      key={c.userId}
                      style={[styles.courierRowCard, isSelected && styles.courierRowCardActive]}
                    >
                      <View style={{ flex: 1, marginRight: 8 }}>
                        <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 6 }}>
                          <Text style={styles.courierName} numberOfLines={1}>{c.username}</Text>
                          {isNearest && (
                            <View style={styles.nearestBadge}>
                              <Text style={styles.nearestBadgeText}>NEAREST</Text>
                            </View>
                          )}
                          <View
                            style={[
                              styles.onlineDot,
                              { backgroundColor: c.isOnline ? "#10B981" : "#9CA3AF" },
                            ]}
                          />
                          <Text style={{ fontSize: 10, fontWeight: "700", color: c.isOnline ? "#059669" : "#6B7280" }}>
                            {c.isOnline ? "Online" : "Offline"}
                          </Text>
                        </View>
                        <Text style={styles.courierMeta}>
                          {c.vehicleType} ({c.vehiclePlate}) • ⭐ {c.rating != null && Number(c.rating) > 0 ? Number(c.rating).toFixed(1) : "New"}
                        </Text>
                        <Text style={{ fontSize: 11, color: "#4338CA", fontWeight: "600", marginTop: 3 }}>
                          📍 {c.city || productCity}
                          {distFromPickup !== null && distFromPickup !== undefined
                            ? ` • ${distFromPickup} km from pickup`
                            : ""}
                        </Text>
                        {distFromUser !== null && distFromUser !== undefined && distFromUser !== distFromPickup && (
                          <Text style={{ fontSize: 10, color: "#6B7280", marginTop: 1 }}>
                            📡 {distFromUser} km from you (GPS)
                          </Text>
                        )}
                      </View>

                      {/* Dedicated Send Button on EACH Delivery Service User */}
                      <TouchableOpacity
                        style={[
                          styles.courierSendBtn,
                          isSelected && styles.courierSendBtnSelected,
                        ]}
                        onPress={() => toggleCourierSelection(c.userId)}
                        activeOpacity={0.8}
                      >
                        {isSelected ? (
                          <>
                            <Check size={13} color="#FFFFFF" strokeWidth={3} style={{ marginRight: 4 }} />
                            <Text style={styles.courierSendBtnText}>Sent ✓</Text>
                          </>
                        ) : (
                          <>
                            <Send size={13} color="#FFFFFF" style={{ marginRight: 4 }} />
                            <Text style={styles.courierSendBtnText}>Send</Text>
                          </>
                        )}
                      </TouchableOpacity>
                    </View>
                  );
                })
              )}

              {selectedCourierIds.length > 0 && (
                <View style={{ backgroundColor: "#ECFDF5", borderWidth: 1, borderColor: "#A7F3D0", borderRadius: 10, padding: 8, marginTop: 4 }}>
                  <Text style={{ fontSize: 11, fontWeight: "700", color: "#065F46", textAlign: "center" }}>
                    ✓ Request queued for {selectedCourierIds.length} delivery partner{selectedCourierIds.length > 1 ? "s" : ""} — tap confirm below to dispatch!
                  </Text>
                </View>
              )}
            </View>
          )}
        </View>

        {/* Recurring Booking Schedule Card */}
        <View style={styles.card}>
          <View style={styles.recurringHeaderRow}>
            <View style={{ flexDirection: "row", alignItems: "center", flex: 1 }}>
              <View style={styles.recurringIconBox}>
                <Repeat size={18} color="#9333EA" />
              </View>
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text style={[styles.cardTitle, { marginBottom: 0 }]}>Make it Recurring</Text>
              </View>
            </View>
            <Switch
              value={isRecurring}
              onValueChange={setIsRecurring}
              trackColor={{ false: "#D1D5DB", true: "#C084FC" }}
              thumbColor={isRecurring ? "#9333EA" : "#F9FAFB"}
            />
          </View>

          {isRecurring && (
            <View style={styles.recurringBody}>
              {/* Frequency Picker: Same Day / Date-Daily / Weekly / Monthly */}
              <Text style={styles.recurringFieldLabel}>Frequency:</Text>
              <View style={styles.freqGrid}>
                {FREQUENCY_OPTIONS.map((opt) => {
                  const active = recurringFrequency === opt.value;
                  return (
                    <TouchableOpacity
                      key={opt.value}
                      style={[styles.freqGridChip, active && styles.freqChipActive]}
                      onPress={() => {
                        setRecurringFrequency(opt.value);
                        if (opt.value === "SameDay") {
                          const now = new Date();
                          const next = new Date(recurringDateTime);
                          next.setFullYear(now.getFullYear(), now.getMonth(), now.getDate());
                          setRecurringDateTime(next);
                        }
                      }}
                    >
                      <Text
                        style={[styles.freqChipText, active && styles.freqChipTextActive]}
                        numberOfLines={1}
                      >
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Date & Time Picker */}
              <Text style={styles.recurringFieldLabel}>
                {recurringFrequency === "SameDay" ? "Today's Time (HH:mm):" : "Start Date & Time:"}
              </Text>
              <TouchableOpacity
                style={styles.recurringPickerBtn}
                onPress={() => setOpenRecurringPicker(true)}
                activeOpacity={0.8}
              >
                <View style={{ flexDirection: "row", alignItems: "center", flex: 1 }}>
                  {recurringFrequency === "SameDay" ? (
                    <Clock size={18} color="#9333EA" style={{ marginRight: 8 }} />
                  ) : (
                    <CalendarIcon size={18} color="#9333EA" style={{ marginRight: 8 }} />
                  )}
                  <Text style={styles.recurringPickerText} numberOfLines={1}>
                    {recurringFrequency === "SameDay"
                      ? `Today • ${format(recurringDateTime, "HH:mm")}`
                      : `${format(recurringDateTime, "MMM dd, yyyy")} • ${format(recurringDateTime, "HH:mm")}`}
                  </Text>
                </View>
                <ChevronDown size={18} color="#9CA3AF" />
              </TouchableOpacity>

              <DatePicker
                modal
                open={openRecurringPicker}
                date={recurringDateTime}
                mode={recurringFrequency === "SameDay" ? "time" : "datetime"}
                minimumDate={recurringFrequency === "SameDay" ? undefined : new Date()}
                onConfirm={(picked) => {
                  setOpenRecurringPicker(false);
                  setRecurringDateTime(picked);
                  if (recurringFrequency === "Weekly") {
                    setRecurringDay(picked.getDay());
                  }
                }}
                onCancel={() => setOpenRecurringPicker(false)}
              />

              {/* Day of Week Picker (For Weekly) */}
              {recurringFrequency === "Weekly" && (
                <>
                  <Text style={styles.recurringFieldLabel}>Day of Week:</Text>
                  <View style={styles.dayChipRow}>
                    {DAY_OPTIONS.map((d) => {
                      const active = recurringDay === d.value;
                      return (
                        <TouchableOpacity
                          key={d.value}
                          style={[styles.dayChip, active && styles.dayChipActive]}
                          onPress={() => setRecurringDay(d.value)}
                        >
                          <Text style={[styles.dayChipText, active && styles.dayChipTextActive]} numberOfLines={1}>
                            {d.short}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </>
              )}

              {/* Rental Duration & Total Occurrences (2–12) */}
              <View style={styles.stepperSplitRow}>
                <View style={styles.stepperCard}>
                  <Text style={styles.stepperLabel}>Duration (Days)</Text>
                  <View style={styles.stepperControls}>
                    <TouchableOpacity
                      style={styles.stepperBtn}
                      onPress={() => handleDateUpdate(startDate, Math.max(1, numberOfDays - 1))}
                    >
                      <Text style={styles.stepperBtnText}>−</Text>
                    </TouchableOpacity>
                    <Text style={styles.stepperValue}>{numberOfDays}</Text>
                    <TouchableOpacity
                      style={styles.stepperBtn}
                      onPress={() => handleDateUpdate(startDate, Math.min(30, numberOfDays + 1))}
                    >
                      <Text style={styles.stepperBtnText}>+</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                <View style={styles.stepperCard}>
                  <Text style={styles.stepperLabel}>Occurrences (2–12)</Text>
                  <View style={styles.stepperControls}>
                    <TouchableOpacity
                      style={styles.stepperBtn}
                      onPress={() => setTotalOccurrences((c) => Math.max(2, c - 1))}
                    >
                      <Text style={styles.stepperBtnText}>−</Text>
                    </TouchableOpacity>
                    <Text style={styles.stepperValue}>{totalOccurrences}x</Text>
                    <TouchableOpacity
                      style={styles.stepperBtn}
                      onPress={() => setTotalOccurrences((c) => Math.min(12, c + 1))}
                    >
                      <Text style={styles.stepperBtnText}>+</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>

              <View style={styles.freqChipRow}>
                {[2, 4, 6, 8, 12].map((cnt) => {
                  const active = totalOccurrences === cnt;
                  return (
                    <TouchableOpacity
                      key={cnt}
                      style={[styles.freqChip, active && styles.freqChipActive]}
                      onPress={() => setTotalOccurrences(cnt)}
                    >
                      <Text style={[styles.freqChipText, active && styles.freqChipTextActive]}>
                        {cnt}x
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Smart Auto-Fallback Toggle */}
              <View style={styles.fallbackBox}>
                <View style={{ flexDirection: "row", alignItems: "center", flex: 1, marginRight: 8 }}>
                  <Sparkles size={18} color="#7C3AED" style={{ marginRight: 8 }} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.fallbackTitle}>Smart Auto-Fallback (Recommended)</Text>
                    <Text style={styles.fallbackDesc}>
                      If this product is unavailable on an upcoming date, automatically request a similar item with the best rating & reviews from another owner.
                    </Text>
                  </View>
                </View>
                <Switch
                  value={autoFallbackEnabled}
                  onValueChange={setAutoFallbackEnabled}
                  trackColor={{ false: "#D1D5DB", true: "#A7F3D0" }}
                  thumbColor={autoFallbackEnabled ? "#059669" : "#F9FAFB"}
                />
              </View>

              {/* Multi-Item Function Bundle Picker (Same Owner) */}
              <View style={styles.bundleSection}>
                <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 6 }}>
                  <Package size={16} color="#7C3AED" style={{ marginRight: 6 }} />
                  <Text style={styles.bundleHeaderTitle}>
                    Function Bundle (Add More Items from Same Owner)
                  </Text>
                </View>
                <Text style={styles.bundleHelperText}>
                  Need multiple items together for your recurring function? Bundle them below — if even 1 item is missing on a future date, we switch ALL items to another single owner who has everything available!
                </Text>

                <TextInput
                  style={styles.bundleNameInput}
                  value={bundleName}
                  onChangeText={setBundleName}
                  placeholder="Event / Function Name (Optional)"
                  placeholderTextColor="#9CA3AF"
                />

                {loadingOwnerItems ? (
                  <ActivityIndicator size="small" color="#9333EA" style={{ marginVertical: 10 }} />
                ) : ownerOtherProducts.length === 0 ? (
                  <Text style={styles.noExtraItemsText}>
                    This owner has no other listed items to bundle.
                  </Text>
                ) : (
                  ownerOtherProducts.map((op) => {
                    const checked = selectedBundleProductIds.includes(op.productId);
                    return (
                      <TouchableOpacity
                        key={op.productId}
                        style={[styles.bundleItemRow, checked && styles.bundleItemRowActive]}
                        onPress={() => toggleBundleItem(op.productId)}
                      >
                        <View style={[styles.courierCheck, checked && styles.courierCheckActive]}>
                          {checked && <Check size={13} color="#FFFFFF" />}
                        </View>
                        <View style={{ flex: 1, marginLeft: 10 }}>
                          <Text style={styles.bundleItemTitle} numberOfLines={1}>
                            {op.title}
                          </Text>
                          <Text style={styles.bundleItemMeta}>
                            Rs. {(op.pricePerDay || 0).toLocaleString()}/day • ⭐ {(op.avgRating || 0).toFixed(1)}
                            {op.subCategoryName ? ` • ${op.subCategoryName}` : ""}
                          </Text>
                        </View>
                      </TouchableOpacity>
                    );
                  })
                )}

                {selectedBundleProductIds.length > 0 && autoFallbackEnabled && (
                  <View style={styles.sameOwnerSwitchBox}>
                    <View style={{ flexDirection: "row", alignItems: "center", flex: 1, marginRight: 8 }}>
                      <Users size={16} color="#047857" style={{ marginRight: 8 }} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.sameOwnerTitle}>
                          All Items from Same Owner ({selectedBundleProductIds.length + 1} items)
                        </Text>
                        <Text style={styles.sameOwnerDesc}>
                          If even 1 item is missing, switch ALL {selectedBundleProductIds.length + 1} function items together to another single top-rated owner who has all items available.
                        </Text>
                      </View>
                    </View>
                    <Switch
                      value={preferSameOwnerBundle}
                      onValueChange={setPreferSameOwnerBundle}
                      trackColor={{ false: "#D1D5DB", true: "#A7F3D0" }}
                      thumbColor={preferSameOwnerBundle ? "#059669" : "#F9FAFB"}
                    />
                  </View>
                )}
              </View>
            </View>
          )}
        </View>

        {/* Pricing Summary */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Booking Summary</Text>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>
              {isRecurring && selectedBundleProductIds.length > 0
                ? `${selectedBundleProductIds.length + 1} Bundle Items (Rs. ${effectiveDailyRate.toLocaleString()}/day) × ${totals.days} day${totals.days > 1 ? "s" : ""}`
                : `Rs. ${productPrice.toLocaleString()} × ${totals.days} day${totals.days > 1 ? "s" : ""}`}
            </Text>
            <Text style={styles.summaryValue}>Rs. {totals.subtotal.toLocaleString()}</Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Service Fee (10%)</Text>
            <Text style={styles.summaryValue}>Rs. {Math.round(totals.serviceFee).toLocaleString()}</Text>
          </View>
          {totals.deliveryFee > 0 && (
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Courier Delivery</Text>
              <Text style={[styles.summaryValue, { color: "#9333EA", fontWeight: "700" }]}>
                + Rs. {totals.deliveryFee}
              </Text>
            </View>
          )}
          <View style={styles.divider} />
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Total</Text>
            <Text style={styles.totalValue}>Rs. {Math.round(totals.total).toLocaleString()}</Text>
          </View>
        </View>

        {/* Rental Terms Card */}
        <View style={[styles.card, { backgroundColor: "#F5F3FF", borderColor: "#DDD6FE" }]}>
          <Text style={[styles.cardTitle, { color: "#4C1D95" }]}>Rental Terms</Text>
          <Text style={styles.termItem}>• Payment is required to confirm booking</Text>
          <Text style={styles.termItem}>• Item must be returned in same condition</Text>
          <Text style={styles.termItem}>• Late returns incur additional charges</Text>
          <Text style={styles.termItem}>• Security deposit may be required</Text>
        </View>
      </ScrollView>

      {/* Footer Action */}
      <View style={styles.footer}>
        <TouchableOpacity 
          style={[
            styles.confirmBtn, 
            (isSubmitting || (!isRecurring && !isAvailable) || isCheckingAvailability) && { opacity: 0.6, backgroundColor: (isRecurring || isAvailable) ? "#9333EA" : "#EF4444" }
          ]}
          onPress={handleBookingSubmit}
          disabled={isSubmitting || (!isRecurring && !isAvailable) || isCheckingAvailability}
        >
          {isRecurring ? (
            <Repeat size={20} color="#FFFFFF" style={{ marginRight: 10 }} />
          ) : (
            <CreditCard size={20} color="#FFFFFF" style={{ marginRight: 10 }} />
          )}
          <Text style={styles.confirmBtnText} numberOfLines={1}>
            {isSubmitting 
              ? "Processing..." 
              : isRecurring
                ? (selectedBundleProductIds.length > 0
                    ? `Start ${selectedBundleProductIds.length + 1}-Item Recurring Bundle`
                    : autoFallbackEnabled ? "Start Recurring (Auto-Fallback)" : "Start Recurring Schedule")
                : isCheckingAvailability 
                  ? "Checking Dates..." 
                  : !isAvailable 
                    ? "Dates Unavailable - Change Dates" 
                    : "Send Booking Request"}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Pickup Location Map Picker Modal */}
      <LocationMapPicker
        visible={showPickupMap}
        onClose={() => setShowPickupMap(false)}
        initialLocation={{
          latitude: pickupLat || product?.latitude || getCityCoords(product?.owner?.city || userCity).latitude,
          longitude: pickupLng || product?.longitude || getCityCoords(product?.owner?.city || userCity).longitude,
          address: pickupAddress || product?.location || `${product?.owner?.city || "Rawalpindi"}, Pakistan`,
          city: product?.owner?.city || userCity || "Rawalpindi",
        }}
        onSelectLocation={(loc) => {
          setPickupAddress(loc.address);
          setPickupLat(loc.latitude);
          setPickupLng(loc.longitude);
          // Re-fetch product-city delivery riders sorted nearest to updated pickup point
          loadNearbyCouriersWithGps(loc.latitude, loc.longitude, productCity);
        }}
        mode="select"
        autoLocate={false}
      />

      {/* Dropoff Location Map Picker Modal (Pin Dropoff Anywhere — e.g. Family in Rawalpindi from Lahore!) */}
      <LocationMapPicker
        visible={showDropoffMap}
        onClose={() => setShowDropoffMap(false)}
        initialLocation={{
          latitude: userGpsLat || pickupLat || product?.latitude || getCityCoords(productCity).latitude,
          longitude: userGpsLng || pickupLng || product?.longitude || getCityCoords(productCity).longitude,
          address: deliveryAddress || product?.location || `${productCity}, Pakistan`,
          city: productCity,
        }}
        onSelectLocation={(loc) => {
          setDeliveryAddress(loc.address);
          setUserGpsLat(loc.latitude);
          setUserGpsLng(loc.longitude);
          loadNearbyCouriersWithGps(pickupLat || product?.latitude, pickupLng || product?.longitude, productCity);
        }}
        mode="select"
        autoLocate={false}
      />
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
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#F3F4F6",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#111827",
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 24,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: "#F3F4F6",
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 5,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#111827",
    marginBottom: 14,
  },
  inputGroup: {
    marginBottom: 14,
  },
  inputLabel: {
    fontSize: 14,
    fontWeight: "bold",
    color: "#374151",
    marginBottom: 8,
  },
  datePickerBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#F9FAFB",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 16,
    paddingHorizontal: 16,
    height: 56,
  },
  innerPicker: {
    flexDirection: "row",
    alignItems: "center",
  },
  dateText: {
    fontSize: 15,
    color: "#111827",
  },
  numberInputBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F9FAFB",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 16,
    paddingHorizontal: 16,
    height: 56,
  },
  numberInput: {
    flex: 1,
    fontSize: 16,
    fontWeight: "bold",
    color: "#111827",
  },
  inputUnit: {
    fontSize: 14,
    color: "#6B7280",
    marginLeft: 8,
  },
  disabledDateBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F3F4F6",
    borderRadius: 16,
    paddingHorizontal: 16,
    height: 56,
  },
  disabledDateText: {
    fontSize: 15,
    color: "#6B7280",
  },
  hintText: {
    fontSize: 12,
    color: "#9CA3AF",
    marginTop: 6,
  },
  statusBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F0FDF4",
    padding: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#DCFCE7",
    marginBottom: 20,
  },
  greenCheck: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: "#22C55E",
    marginRight: 12,
  },
  statusTitle: {
    fontSize: 14,
    fontWeight: "bold",
    color: "#166534",
  },
  statusDesc: {
    fontSize: 12,
    color: "#15803D",
    marginTop: 2,
  },
  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  summaryLabel: {
    fontSize: 13,
    color: "#6B7280",
    flex: 1,
    marginRight: 10,
  },
  summaryValue: {
    fontSize: 14,
    fontWeight: "700",
    color: "#111827",
  },
  divider: {
    height: 1,
    backgroundColor: "#F3F4F6",
    marginVertical: 10,
  },
  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  totalLabel: {
    fontSize: 16,
    fontWeight: "800",
    color: "#111827",
  },
  totalValue: {
    fontSize: 20,
    fontWeight: "800",
    color: "#9333EA",
  },
  termItem: {
    fontSize: 12,
    color: "#5B21B6",
    lineHeight: 19,
    marginBottom: 4,
  },
  footer: {
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: "#F3F4F6",
  },
  confirmBtn: {
    backgroundColor: "#9333EA",
    height: 54,
    borderRadius: 16,
    paddingHorizontal: 16,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#9333EA",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 6,
  },
  confirmBtnText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "800",
    flexShrink: 1,
  },
  deliveryOptionsRow: {
    flexDirection: "row",
    gap: 12,
    marginTop: 12,
  },
  deliveryOptionCard: {
    flex: 1,
    backgroundColor: "#F9FAFB",
    borderWidth: 1.5,
    borderColor: "#E5E7EB",
    borderRadius: 16,
    padding: 12,
  },
  deliveryOptionCardActive: {
    borderColor: "#9333EA",
    backgroundColor: "#FAF5FF",
  },
  deliveryCardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  deliveryIconBox: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#F3E8FF",
    justifyContent: "center",
    alignItems: "center",
  },
  deliveryIconBoxActive: {
    backgroundColor: "#9333EA",
  },
  deliveryFeeBadge: {
    backgroundColor: "#F3E8FF",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  deliveryFeeText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#9333EA",
  },
  deliveryOptionTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#111827",
  },
  deliveryOptionSubtitle: {
    fontSize: 11,
    color: "#6B7280",
    marginTop: 4,
    lineHeight: 14,
  },
  deliveryAddressContainer: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "#F3F4F6",
  },
  deliveryAddressLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: "#374151",
    marginBottom: 6,
  },
  deliveryAddressInput: {
    backgroundColor: "#F3F4F6",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: "#111827",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  recurringHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  recurringIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: "#F3E8FF",
    justifyContent: "center",
    alignItems: "center",
  },
  recurringSub: {
    fontSize: 11,
    color: "#6B7280",
    marginTop: 2,
  },
  recurringBody: {
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: "#F3F4F6",
  },
  recurringFieldLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: "#374151",
    marginBottom: 8,
    marginTop: 6,
  },
  dayChipRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 4,
    marginBottom: 8,
  },
  dayChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: "#F3F4F6",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    alignItems: "center",
    justifyContent: "center",
  },
  dayChipActive: {
    backgroundColor: "#9333EA",
    borderColor: "#9333EA",
  },
  dayChipText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#374151",
  },
  dayChipTextActive: {
    color: "#FFFFFF",
  },
  freqChipRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 8,
  },
  freqGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 10,
  },
  freqGridChip: {
    width: "48%",
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 10,
    backgroundColor: "#F3F4F6",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  recurringPickerBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#F9FAFB",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 48,
    marginBottom: 10,
  },
  recurringPickerText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#111827",
  },
  stepperSplitRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 4,
    marginBottom: 10,
  },
  stepperCard: {
    flex: 1,
    backgroundColor: "#F9FAFB",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 12,
    padding: 10,
    alignItems: "center",
  },
  stepperLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: "#4B5563",
    marginBottom: 8,
  },
  stepperControls: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    width: "100%",
  },
  stepperBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: "#F3E8FF",
    borderWidth: 1,
    borderColor: "#DDD6FE",
    justifyContent: "center",
    alignItems: "center",
  },
  stepperBtnText: {
    fontSize: 16,
    fontWeight: "800",
    color: "#7C3AED",
  },
  stepperValue: {
    fontSize: 15,
    fontWeight: "800",
    color: "#111827",
  },
  freqChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: "#F3F4F6",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  freqChipActive: {
    backgroundColor: "#F3E8FF",
    borderColor: "#9333EA",
  },
  freqChipText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#4B5563",
  },
  freqChipTextActive: {
    color: "#7C3AED",
  },
  fallbackBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FAF5FF",
    borderWidth: 1.5,
    borderColor: "#E9D5FF",
    borderRadius: 14,
    padding: 12,
    marginTop: 8,
  },
  fallbackTitle: {
    fontSize: 12,
    fontWeight: "800",
    color: "#581C87",
  },
  fallbackDesc: {
    fontSize: 11,
    color: "#6B21A8",
    marginTop: 2,
    lineHeight: 15,
  },
  courierListHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 14,
    marginBottom: 4,
  },
  courierListTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#111827",
  },
  selectAllText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#9333EA",
  },
  courierHelperText: {
    fontSize: 11,
    color: "#6B7280",
    lineHeight: 16,
    marginBottom: 10,
  },
  courierRowCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F9FAFB",
    borderWidth: 1.5,
    borderColor: "#E5E7EB",
    borderRadius: 12,
    padding: 10,
    marginBottom: 8,
  },
  courierRowCardActive: {
    backgroundColor: "#FAF5FF",
    borderColor: "#9333EA",
  },
  courierCheck: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: "#D1D5DB",
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
  },
  courierCheckActive: {
    backgroundColor: "#9333EA",
    borderColor: "#9333EA",
  },
  courierName: {
    fontSize: 13,
    fontWeight: "700",
    color: "#111827",
    flexShrink: 1,
  },
  nearestBadge: {
    backgroundColor: "#DCFCE7",
    borderWidth: 1,
    borderColor: "#86EFAC",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  nearestBadgeText: {
    fontSize: 9,
    fontWeight: "800",
    color: "#15803D",
    letterSpacing: 0.4,
  },
  onlineDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  courierMeta: {
    fontSize: 11,
    color: "#6B7280",
    marginTop: 2,
  },
  courierDistPill: {
    backgroundColor: "#F3E8FF",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  courierDistText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#7C3AED",
  },
  courierSendBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#9333EA",
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
    minWidth: 78,
  },
  courierSendBtnSelected: {
    backgroundColor: "#059669",
  },
  courierSendBtnText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
  bundleSection: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "#EDE9FE",
  },
  bundleHeaderTitle: {
    fontSize: 13,
    fontWeight: "800",
    color: "#581C87",
    flex: 1,
  },
  bundleHelperText: {
    fontSize: 11,
    color: "#6B7280",
    lineHeight: 16,
    marginBottom: 8,
  },
  bundleNameInput: {
    backgroundColor: "#F9FAFB",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 12,
    color: "#111827",
    marginBottom: 8,
  },
  noExtraItemsText: {
    fontSize: 11,
    color: "#9CA3AF",
    fontStyle: "italic",
    marginBottom: 6,
  },
  bundleItemRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F9FAFB",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 10,
    padding: 9,
    marginBottom: 6,
  },
  bundleItemRowActive: {
    backgroundColor: "#F5F3FF",
    borderColor: "#9333EA",
  },
  bundleItemTitle: {
    fontSize: 12,
    fontWeight: "700",
    color: "#111827",
  },
  bundleItemMeta: {
    fontSize: 11,
    color: "#6B7280",
    marginTop: 1,
  },
  sameOwnerSwitchBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#ECFDF5",
    borderWidth: 1.5,
    borderColor: "#A7F3D0",
    borderRadius: 12,
    padding: 10,
    marginTop: 6,
  },
  sameOwnerTitle: {
    fontSize: 12,
    fontWeight: "800",
    color: "#065F46",
  },
  sameOwnerDesc: {
    fontSize: 11,
    color: "#047857",
    marginTop: 2,
    lineHeight: 15,
  },
});
