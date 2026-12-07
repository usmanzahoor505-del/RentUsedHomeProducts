import { NativeModules, PermissionsAndroid, Platform } from "react-native";
import axios from "axios";

const geoHttp = axios.create({
  timeout: 5000,
});

export const PAKISTANI_CITIES_COORDS = {
  rawalpindi: {
    name: "Rawalpindi",
    latitude: 33.5973,
    longitude: 73.0479,
  },
  islamabad: {
    name: "Islamabad",
    latitude: 33.6844,
    longitude: 73.0479,
  },
  lahore: {
    name: "Lahore",
    latitude: 31.5204,
    longitude: 74.3587,
  },
  karachi: {
    name: "Karachi",
    latitude: 24.8607,
    longitude: 67.0011,
  },
  peshawar: {
    name: "Peshawar",
    latitude: 34.0151,
    longitude: 71.5249,
  },
  faisalabad: {
    name: "Faisalabad",
    latitude: 31.4504,
    longitude: 73.1350,
  },
  multan: {
    name: "Multan",
    latitude: 30.1575,
    longitude: 71.5249,
  },
  quetta: {
    name: "Quetta",
    latitude: 30.1798,
    longitude: 66.9750,
  },
  sialkot: {
    name: "Sialkot",
    latitude: 32.4945,
    longitude: 74.5229,
  },
  gujranwala: {
    name: "Gujranwala",
    latitude: 32.1877,
    longitude: 74.1945,
  },
  hyderabad: {
    name: "Hyderabad",
    latitude: 25.3960,
    longitude: 68.3578,
  },
};

export const getCityCoords = (cityName) => {
  if (!cityName) return PAKISTANI_CITIES_COORDS.rawalpindi;
  const lower = cityName.trim().toLowerCase();
  for (const [key, val] of Object.entries(PAKISTANI_CITIES_COORDS)) {
    if (lower.includes(key)) {
      return val;
    }
  }
  return PAKISTANI_CITIES_COORDS.rawalpindi;
};

export const requestLocationPermission = async () => {
  if (Platform.OS === "android") {
    try {
      const granted = await PermissionsAndroid.requestMultiple([
        PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
        PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
      ]);
      const fineGranted =
        granted[PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION] ===
        PermissionsAndroid.RESULTS.GRANTED;
      const coarseGranted =
        granted[PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION] ===
        PermissionsAndroid.RESULTS.GRANTED;
      return fineGranted || coarseGranted;
    } catch (err) {
      console.warn("Location permission error:", err);
      return false;
    }
  }
  return true;
};

// Fetch real-time user GPS coordinates with multi-tier fallback (Native Hardware GPS -> IP -> City)
export const fetchUserCurrentLocation = async (fallbackCity = "Rawalpindi") => {
  // 1. Ensure Android runtime location permissions are granted
  const hasPermission = await requestLocationPermission();
  let locationDisabled = false;

  // 2. Tier 1: Real Android hardware / fused GPS via native DeviceLocationModule
  if (Platform.OS === "android" && hasPermission && NativeModules.DeviceLocation?.getCurrentPosition) {
    try {
      const gps = await NativeModules.DeviceLocation.getCurrentPosition(7000);
      if (gps && typeof gps.latitude === "number" && typeof gps.longitude === "number") {
        return {
          latitude: parseFloat(gps.latitude.toFixed(5)),
          longitude: parseFloat(gps.longitude.toFixed(5)),
          accuracy: gps.accuracy || null,
          provider: gps.provider || "gps",
          city: fallbackCity,
          address: `${fallbackCity}, Pakistan`,
          source: "gps",
        };
      }
    } catch (err) {
      if (err?.code === "LOCATION_DISABLED") {
        locationDisabled = true;
      }
      console.warn("Native GPS error:", err?.code || err?.message);
    }
  }

  // 3. Tier 2: Network/IP geolocation fallback (uses axios timeout to avoid RN 0.85 AbortController RangeError)
  try {
    const res = await geoHttp.get("https://ipwho.is/", { timeout: 4000 });
    const data = res?.data;
    if (data && data.success && data.latitude && data.longitude) {
      return {
        latitude: parseFloat(Number(data.latitude).toFixed(5)),
        longitude: parseFloat(Number(data.longitude).toFixed(5)),
        city: data.city || fallbackCity,
        address: `${data.city || "Your Location"}, Pakistan`,
        source: "network_gps",
        locationDisabled,
      };
    }
  } catch (_e1) {
    try {
      const res2 = await geoHttp.get("http://ip-api.com/json", { timeout: 4000 });
      const data2 = res2?.data;
      if (data2 && data2.status === "success" && data2.lat && data2.lon) {
        return {
          latitude: parseFloat(Number(data2.lat).toFixed(5)),
          longitude: parseFloat(Number(data2.lon).toFixed(5)),
          city: data2.city || data2.regionName || fallbackCity,
          address: `${data2.city || data2.regionName || "Your Location"}, Pakistan`,
          source: "network_gps",
          locationDisabled,
        };
      }
    } catch (_e2) {}
  }

  // 4. Tier 3: Fallback to registered city coordinates
  const cityCoord = getCityCoords(fallbackCity);
  return {
    latitude: cityCoord.latitude,
    longitude: cityCoord.longitude,
    city: cityCoord.name,
    address: `${cityCoord.name}, Pakistan`,
    source: "city_default",
    locationDisabled,
  };
};

// Haversine formula distance calculation in kilometers
export const calculateDistanceKm = (lat1, lon1, lat2, lon2) => {
  if (!lat1 || !lon1 || !lat2 || !lon2) return null;
  const R = 6371; // Earth radius in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180.0;
  const dLon = ((lon2 - lon1) * Math.PI) / 180.0;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180.0) *
      Math.cos((lat2 * Math.PI) / 180.0) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
};

// Reverse-geocode GPS coordinates into full street / area / city address via OpenStreetMap Nominatim
export const reverseGeocodeAddress = async (lat, lng, fallbackCity = "Rawalpindi") => {
  if (lat == null || lng == null) {
    return `${fallbackCity || "Rawalpindi"}, Pakistan`;
  }
  try {
    const res = await geoHttp.get(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`,
      {
        timeout: 6000,
        headers: {
          "User-Agent": "RentUsedProductsApp/1.0",
          "Accept-Language": "en",
        },
      }
    );
    if (res && res.status >= 200 && res.status < 300) {
      const data = res.data;
      const addr = data?.address || {};
      const streetPart = [
        addr.house_number,
        addr.road || addr.pedestrian || addr.residential || addr.footway || addr.path,
      ]
        .filter(Boolean)
        .join(" ")
        .trim();
      const areaPart =
        addr.neighbourhood ||
        addr.suburb ||
        addr.quarter ||
        addr.hamlet ||
        addr.village ||
        addr.city_district ||
        "";
      const cityPart =
        addr.city ||
        addr.town ||
        addr.municipality ||
        addr.state_district ||
        addr.county ||
        "";

      const parts = [];
      [streetPart, areaPart, cityPart].forEach((p) => {
        const clean = (p || "").trim();
        if (clean && !parts.some((existing) => existing.toLowerCase() === clean.toLowerCase())) {
          parts.push(clean);
        }
      });

      if (parts.length >= 2) {
        return parts.join(", ");
      }
      if (data?.display_name) {
        const displayParts = data.display_name
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 3);
        if (displayParts.length > 0) {
          return displayParts.join(", ");
        }
      }
      if (parts.length === 1) {
        return parts[0];
      }
    }
  } catch (err) {
    console.warn("Reverse geocoding failed:", err?.message);
  }
  const cityCoord = getCityCoords(fallbackCity);
  return `${cityCoord.name}, Pakistan`;
};
