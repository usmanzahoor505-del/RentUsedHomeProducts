import React, { useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  TextInput,
  Image,
  Dimensions,
  Alert,
  Switch,
  ActivityIndicator,
  PermissionsAndroid,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";


const { width } = Dimensions.get("window");
import { useNavigate, useParams } from "react-router";
import {
  ArrowLeft,
  Upload,
  X,
  Laptop,
  Sofa,
  Wrench,
  UtensilsCrossed,
  MoreHorizontal,
  Package,
  ChevronDown,
  MapPin,
  Navigation,
  Layers,
} from "lucide-react-native";
import { launchImageLibrary } from "react-native-image-picker";
import Slider from "@react-native-community/slider";
import axios from "axios";
import { API_URL, IMAGE_BASE_URL } from "../utils/api";
import { useUser } from "../context/UserContext";
import LocationMapPicker from "../Components/LocationMapPicker";
import { getCityCoords } from "../utils/locationUtils";

// Hardcoded dropdown options for each attribute
const ATTRIBUTE_OPTIONS = {
  // Electronics - Laptops
  "Brand":        ["Apple", "Dell", "HP", "Lenovo", "Asus", "Acer", "MSI", "Samsung", "Other"],
  "Processor":    ["Intel Core i3", "Intel Core i5", "Intel Core i7", "Intel Core i9", "AMD Ryzen 5", "AMD Ryzen 7", "AMD Ryzen 9", "Apple M1", "Apple M2"],
  "RAM":          ["4GB", "8GB", "12GB", "16GB", "32GB", "64GB"],
  "Storage":      ["128GB", "256GB", "512GB", "1TB", "2TB"],
  "Screen Size":  ["11 inch", "13 inch", "14 inch", "15.6 inch", "16 inch", "17 inch"],
  // Electronics - Smartphones
  "Model":        ["iPhone 14", "iPhone 15", "Samsung S23", "Samsung S24", "Pixel 8", "OnePlus 12", "Xiaomi 13", "Other"],
  "Battery":      ["3000 mAh", "4000 mAh", "5000 mAh", "6000 mAh"],
  "Camera":       ["12 MP", "48 MP", "50 MP", "64 MP", "108 MP", "200 MP"],
  // Electronics - Cameras
  "Type":         ["DSLR", "Mirrorless", "Point & Shoot", "Action Camera", "Security Camera", "Sofa", "L-Shape", "Recliner", "Wooden", "Office", "Gaming", "Bar", "Folding"],
  "Megapixels":   ["12 MP", "20 MP", "24 MP", "36 MP", "45 MP", "61 MP"],
  "Storage Type": ["SD Card", "CFast", "XQD", "Internal Only"],
  "Lens":         ["Kit Lens", "Wide Angle", "Telephoto", "Prime", "Macro"],
  // Electronics - Tablets & Accessories
  "Connectivity": ["Wi-Fi Only", "Wi-Fi + 4G", "Wi-Fi + 5G"],
  "Compatibility":["Android", "iOS", "Windows", "Universal"],
  "Color":        ["Black", "White", "Silver", "Gold", "Blue", "Red", "Grey", "Brown"],
  // Furniture
  "Size":         ["Single", "Double", "Queen", "King", "Small", "Medium", "Large", "Extra Large"],
  "Material":     ["Wood", "Metal", "Plastic", "Fabric", "Leather", "Glass", "Foam"],
  "Seating Capacity": ["1 Person", "2 Persons", "3 Persons", "4 Persons", "6 Persons", "8+ Persons"],
  "Shape":        ["Round", "Square", "Rectangle", "Oval"],
  "Doors":        ["1 Door", "2 Doors", "3 Doors", "4 Doors", "Sliding"],
  "Adjustable":   ["Yes", "No"],
  // Tools - Power Drills & Drivers
  "Drill Type":         ["Hammer Drill", "Impact Driver", "Drill Driver", "Right Angle Drill", "Rotary Hammer"],
  "Voltage":            ["12V", "18V", "20V", "24V", "36V", "Corded"],
  "Chuck Size":         ["3/8 inch", "1/2 inch", "1/4 inch"],
  "Maximum RPM":        ["500 RPM", "1000 RPM", "1500 RPM", "2000 RPM", "2500 RPM", "3000 RPM"],
  "Motor Type":         ["Brushed", "Brushless"],
  // Tools - Cutting & Sawing Tools
  "Saw Type":           ["Circular Saw", "Miter Saw", "Reciprocating Saw", "Jigsaw", "Table Saw", "Band Saw"],
  "Blade Diameter":     ["6.5 inch", "7.25 inch", "10 inch", "12 inch"],
  "Maximum Cut Depth":  ["1.5 inch", "2 inch", "2.5 inch", "3 inch", "3.5 inch"],
  "Bevel Capacity":     ["45°", "48°", "50°", "52°", "60°"],
  "Amperage":           ["7.5A", "10A", "12A", "15A", "20A"],
  // Tools - Fastening Tools
  "Fastener Size":      ["16 Gauge", "18 Gauge", "21 Degree", "30-34 Degree"],
  "Drive Size":         ["1/4 inch", "3/8 inch", "1/2 inch", "3/4 inch"],
  "Maximum Torque":     ["100 Nm", "150 Nm", "200 Nm", "300 Nm", "400 Nm", "500 Nm"],
  "Magazine Capacity":  ["50 Nails", "100 Nails", "150 Nails", "200 Nails"],
  // Tools - Sanding & Grinding Tools
  "Sander Type":        ["Orbital Sander", "Belt Sander", "Angle Grinder", "Detail Sander", "Disc Sander"],
  "Pad/Belt Size":      ["4x24 inch", "3x21 inch", "5 inch", "6 inch"],
  "Orbit Diameter":     ["3/16 inch", "3/32 inch", "1/8 inch"],
  "Speed":              ["Variable Speed", "Fixed RPM", "5000 OPM", "10000 OPM", "12000 OPM"],
  "Dust Extraction Port": ["Yes", "No"],
  // Tools - Hand Tool Sets
  "Set Type":           ["Socket Set", "Screwdriver Set", "Wrench Set", "Combination Set", "Hex Key Set"],
  "Drive System":       ["Metric", "SAE (Imperial)", "Torx", "Metric + SAE"],
  "Piece Count":        ["20 Pc", "40 Pc", "72 Pc", "100 Pc", "148 Pc", "200+ Pc"],
  "Case Type":          ["Hard Shell Case", "Roll-up Pouch", "Blow Mold Case", "Carrying Bag", "No Case"],
  // Kitchen - Cookware & Bakeware
  "Heat Source Compatibility": ["Induction", "Gas", "Electric", "Oven-Safe", "All Stovetops"],
  "Capacity/Size":    ["Individual", "5-Quart", "8-Quart", "10-inch", "12-inch", "3-Tier", "Family-Sized"],
  "Coating Type":     ["Non-Stick", "Ceramic Coating", "Uncoated Stainless Steel", "Enameled Cast Iron", "PFAS-Free"],
  "Specialty Function": ["Stackable", "Space-Saving", "Rapid-Heating", "Dishwasher-Safe", "Multi-Purpose"],
  // Kitchen - Small Kitchen Appliances
  "Appliance Type":   ["Air Fryer", "Smart Blender", "Induction Cooktop", "Coffee Roaster", "Slow Cooker", "Instant Pot", "Toaster Oven"],
  "Connectivity":     ["Wi-Fi Enabled", "App-Controlled", "AI-Assisted", "Voice-Activated", "No Connectivity"],
  "Sustainability Rating": ["A Energy Rating", "Energy-Efficient", "Eco-Friendly Materials", "Standard", "Not Rated"],
  "Form Factor":      ["Portable", "Countertop", "Integrated", "Multi-Functional", "Compact"],
  "Finishes/Colors":  ["Matte Black", "Brushed Metal", "Earthy Tones", "Retro Style", "Stainless Steel", "White", "Red"],
  // Kitchen - Tableware & Dinnerware
  "Item Type":        ["Plates", "Bowls", "Mugs", "Cutlery Sets", "Teapots", "Serving Platters", "Glasses"],
  "Style":            ["Minimalist", "Artisanal/Handmade", "Modern Rustic", "Patterned", "Fluted", "Classic"],
  "Color Palette":    ["Earthy Brown", "Soft Sage", "Muted Greige", "Deep Aubergine", "White", "Navy Blue", "Terracotta"],
  "Durability":       ["Microwave-Safe", "Dishwasher-Safe", "Chip-Resistant", "Scratch-Resistant", "All of the Above"],
  // Kitchen - Organization & Storage
  "Storage Location": ["Pantry", "Drawer", "Under-Sink", "Countertop", "Wall-Mounted", "Fridge"],
  "Container Type":   ["Modular Canisters", "Stacking Bins", "Rotating Lazy Susan", "Spice Rack", "Glass Jars", "Drawer Dividers"],
  "Specialized Use":  ["Produce Drawers", "Bread Box", "Fridge Organization Kit", "Cutlery Tray", "Pot & Pan Organizer"],
  "Feature":          ["Airtight Seal", "Transparent", "Ventilated", "Collapsible", "Labeled", "BPA-Free"],
  // Kitchen - Preparation & Culinary Tools
  "Tool Type":        ["Chef's Knife", "Silicone Spatula", "Wooden Spoon", "Measuring Cups", "Garlic Crusher", "Whisk", "Peeler"],
  "Ergonomics":       ["Ergonomic Handle", "Heat-Resistant", "Non-Slip Grip", "Weighted", "Ambidextrous"],
  "Functional Need":  ["Peelers", "Graters", "Sifters", "Whippers", "Choppers", "Mandolines"],
  "Aesthetic Style":  ["Modern Minimalist", "Rustic", "Industrial", "Vibrant Colors", "Neutral Tones"],
  // General
  "Condition":    ["Brand New", "Like New", "Good", "Fair", "Needs Repair"],
};



const pakistaniCities = [
  "Rawalpindi",
  "Islamabad",
  "Lahore",
  "Karachi",
  "Faisalabad",
  "Multan",
  "Peshawar",
  "Quetta",
  "Sialkot",
  "Gujranwala",
  "Hyderabad",
];

export default function AddProductScreen() {
  const navigate = useNavigate();
  const { id: editProductId } = useParams();
  const isEditMode = Boolean(editProductId);
  const { userId, userCity } = useUser();
  const initialCoords = getCityCoords(userCity);

  // Form State
  const [images, setImages] = useState([]);
  const [removedImageIds, setRemovedImageIds] = useState([]);
  const [loadingExisting, setLoadingExisting] = useState(isEditMode);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [selectedCity, setSelectedCity] = useState(userCity || initialCoords.name);
  const [showCityDropdown, setShowCityDropdown] = useState(false);
  const [showMapPicker, setShowMapPicker] = useState(false);
  const [productLat, setProductLat] = useState(initialCoords.latitude);
  const [productLng, setProductLng] = useState(initialCoords.longitude);
  const [productRadiusKm, setProductRadiusKm] = useState(3);
  const [locationAddress, setLocationAddress] = useState(`${userCity || initialCoords.name}, Pakistan`);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [selectedSubCategoryId, setSelectedSubCategoryId] = useState(null);
  const [selectedSubCategoryName, setSelectedSubCategoryName] = useState("");
  const [selectedAttributes, setSelectedAttributes] = useState({});
  const [condition, setCondition] = useState(8);
  const [availableImmediately, setAvailableImmediately] = useState(true);

  // API Data State
  const [categories, setCategories] = useState([]);
  const [subCategories, setSubCategories] = useState([]);
  const [categoryAttributes, setCategoryAttributes] = useState([]);
  const [loadingAttributes, setLoadingAttributes] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showSubModal, setShowSubModal] = useState(false);
  const [activeAttrModal, setActiveAttrModal] = useState(null);

  // Icon Mapping for Categories
  const getCategoryIcon = (name) => {
    switch (name?.toLowerCase()) {
      case "electronics": return Laptop;
      case "furniture": return Sofa;
      case "tools": return Wrench;
      case "kitchen": return UtensilsCrossed;
      default: return Package;
    }
  };

  React.useEffect(() => {
    fetchData();
  }, [editProductId]);

  const fetchData = async () => {
    try {
      const response = await axios.get(`${API_URL}/categories`);
      setCategories(response.data);

      if (isEditMode && editProductId) {
        await loadExistingProduct(editProductId);
      }
    } catch (error) {
      console.error("Failed to fetch categories", error);
    } finally {
      setLoadingExisting(false);
    }
  };

  const loadExistingProduct = async (productId) => {
    try {
      setLoadingExisting(true);
      const res = await axios.get(`${API_URL}/products/${productId}`);
      const p = res.data;
      if (!p) return;

      setTitle(p.title || "");
      setDescription(p.description || "");
      setPrice(p.pricePerDay != null ? String(p.pricePerDay) : "");
      setCondition(p.condition != null ? Number(p.condition) : 8);
      setAvailableImmediately((p.status || "Available") === "Available");

      if (p.location) {
        setLocationAddress(p.location);
        const lowerLoc = p.location.toLowerCase();
        const matchedCity = pakistaniCities.find((c) => lowerLoc.includes(c.toLowerCase()));
        if (matchedCity) setSelectedCity(matchedCity);
      }
      if (p.latitude != null) setProductLat(Number(p.latitude));
      if (p.longitude != null) setProductLng(Number(p.longitude));
      if (p.radiusKm != null) setProductRadiusKm(Number(p.radiusKm));

      const existingImgs = (p.images || []).map((img) => {
        const rawUrl = img.imageUrl || "";
        return {
          imageId: img.imageId,
          imageUrl: rawUrl,
          uri: rawUrl.startsWith("/") ? `${IMAGE_BASE_URL}${rawUrl}` : rawUrl,
          isPrimary: Boolean(img.isPrimary),
          isExisting: true,
        };
      });
      setImages(existingImgs);
      setRemovedImageIds([]);

      const catId = p.category?.categoryId;
      const subCatId = p.subCategoryId;
      if (catId) {
        setSelectedCategory(catId);
        const subRes = await axios.get(`${API_URL}/categories/sub/${catId}`).catch(() => ({ data: [] }));
        const subs = subRes.data || [];
        setSubCategories(subs);

        const resolvedSubId = subCatId || subs[0]?.categoryId || null;
        if (resolvedSubId) {
          setSelectedSubCategoryId(resolvedSubId);
          const matchedSub = subs.find((s) => (s.categoryId || s.attributeId) === resolvedSubId);
          setSelectedSubCategoryName(matchedSub?.categoryName || matchedSub?.name || "");

          const attrRes = await axios
            .get(`${API_URL}/categoryattributes/bycategory/${resolvedSubId}`)
            .catch(() => ({ data: [] }));
          const attrs = attrRes.data || [];
          setCategoryAttributes(attrs);

          const prefilledAttrs = {};
          (p.attributes || []).forEach((pa) => {
            const match = attrs.find(
              (a) =>
                a.attributeId === pa.attributeId ||
                a.name?.toLowerCase() === pa.attributeName?.toLowerCase()
            );
            if (match) {
              prefilledAttrs[match.attributeId] = pa.value;
            }
          });
          setSelectedAttributes(prefilledAttrs);
        }
      }
    } catch (err) {
      console.error("Failed to load existing product:", err);
      Alert.alert("Error", "Could not load product details for editing.");
    } finally {
      setLoadingExisting(false);
    }
  };

  const handleCategorySelect = async (catId) => {
    setSelectedCategory(catId);
    setSelectedSubCategoryId(null);
    setSelectedSubCategoryName("");
    setSubCategories([]);
    setCategoryAttributes([]);
    setSelectedAttributes({});

    try {
      // Approach B: Fetch normalized subcategories from api/categories/sub/{catId}
      const response = await axios.get(`${API_URL}/categories/sub/${catId}`);
      console.log("Sub-Categories for Category " + catId + ":", response.data);
      setSubCategories(response.data || []);
    } catch (error) {
      console.error("Failed to fetch sub-categories", error);
      setSubCategories([]);
    }
  };

  const handleSubCategorySelect = async (subCatId, subCatName) => {
    setSelectedSubCategoryId(subCatId);
    setSelectedSubCategoryName(subCatName);
    setSelectedAttributes({});
    setShowSubModal(false);
    setLoadingAttributes(true);

    try {
      // Approach B: Fetch normalized individual attributes for this subcategory
      const res = await axios.get(`${API_URL}/categoryattributes/bycategory/${subCatId}`);
      console.log("Attributes for SubCategory " + subCatId + ":", res.data);
      setCategoryAttributes(res.data || []);
    } catch (error) {
      console.error("Failed to fetch attributes", error);
      setCategoryAttributes([]);
    } finally {
      setLoadingAttributes(false);
    }
  };

  const handleImageUpload = async () => {
    console.log("=== Image Upload Triggered ===");
    if (images.length >= 5) {
      Alert.alert("Limit Reached", "Maximum 5 images allowed.");
      return;
    }

    // Android permission check: Only required on Android 12 and below (API < 33)
    // On Android 13+ (API 33+), the system Photo Picker runs out-of-process and requires zero permissions.
    if (Platform.OS === "android" && Platform.Version < 33) {
      try {
        const granted = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.READ_EXTERNAL_STORAGE,
          {
            title: "Storage Permission",
            message: "App needs access to your gallery to select product photos.",
            buttonNeutral: "Ask Me Later",
            buttonNegative: "Cancel",
            buttonPositive: "Allow",
          }
        );

        if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
          Alert.alert("Permission Denied", "Please allow gallery access in settings to upload images.");
          return;
        }
      } catch (err) {
        console.warn("Permission error:", err);
      }
    }

    const options = {
      mediaType: "photo",
      selectionLimit: 5 - images.length,
      quality: 0.7,
      maxWidth: 1024,
      maxHeight: 1024,
      includeBase64: true,
    };

    console.log("Launching Image Library with options:", options);

    launchImageLibrary(options, (response) => {
      if (response.didCancel) {
        console.log("User cancelled image picker");
        return;
      }
      if (response.errorCode) {
        console.error("ImagePicker Error:", response.errorCode, response.errorMessage);
        Alert.alert("Image Picker Notice", response.errorMessage || "Could not open image picker.");
        return;
      }
      if (response.assets && response.assets.length > 0) {
        console.log("Images selected:", response.assets.length);
        const newImages = response.assets.map((asset, idx) => {
          let uri = asset.uri;
          if (Platform.OS === "android" && !uri.startsWith("content://") && !uri.startsWith("file://")) {
            uri = `file://${uri}`;
          }
          let fileName = asset.fileName || `image_${Date.now()}_${idx}.jpg`;
          if (!fileName.match(/\.(jpg|jpeg|png|webp)$/i)) {
            const ext = asset.type === "image/png" ? ".png" : ".jpg";
            fileName = `${fileName}${ext}`;
          }
          return {
            uri: uri,
            fileName: fileName,
            type: asset.type || "image/jpeg",
            base64: asset.base64 || null,
          };
        });
        setImages((prev) => [...prev, ...newImages].slice(0, 5));
      }
    });
  };

  const removeImage = (index) => {
    const target = images[index];
    if (target?.isExisting && target.imageId) {
      setRemovedImageIds((prev) => [...prev, target.imageId]);
    }
    const newImages = [...images];
    newImages.splice(index, 1);
    setImages(newImages);
  };

  const handleSubmit = async () => {
    // Validation
    if (!title.trim()) {
      Alert.alert("Missing Field", "Please enter a product title.");
      return;
    }
    if (!price || isNaN(parseFloat(price)) || parseFloat(price) <= 0) {
      Alert.alert("Missing Field", "Please enter a valid price per day.");
      return;
    }
    if (!selectedCategory) {
      Alert.alert("Missing Field", "Please select a main category.");
      return;
    }
    if (!selectedSubCategoryId) {
      Alert.alert("Missing Field", "Please select a sub-category (e.g. Laptops).");
      return;
    }

    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      // Build attributes array — each attr has real DB attributeId from Category_Attributes
      const attributesPayload = Object.entries(selectedAttributes)
        .filter(([_, val]) => val && val.trim() !== "")
        .map(([attrId, val]) => {
          const attr = categoryAttributes.find(a => a.attributeId.toString() === attrId.toString() || a.name === attrId);
          return {
            attributeId: attr ? attr.attributeId : (parseInt(attrId) || 0),
            attributeName: attr ? attr.name : attrId,
            value: val
          };
        });

      const effectiveUserId = userId || 14;

      const payload = {
        title:          title.trim(),
        description:    description.trim(),
        userId:         effectiveUserId,
        categoryId:     selectedCategory,
        subCategoryId:  selectedSubCategoryId,
        condition:      parseInt(condition),
        pricePerDay:    parseFloat(price),
        location:       locationAddress || selectedCity || userCity || "Rawalpindi, Pakistan",
        latitude:       productLat,
        longitude:      productLng,
        radiusKm:       productRadiusKm,
        status:         availableImmediately ? "Available" : "Unavailable",
        attributes:     attributesPayload,
      };

      console.log(`=== ${isEditMode ? "Updating" : "Submitting"} Product ===`, JSON.stringify(payload, null, 2));

      let productId = editProductId ? parseInt(editProductId) : null;
      if (isEditMode && productId) {
        // Step 1 (Edit Mode): Update existing product fields & attributes
        await axios.put(`${API_URL}/products/${productId}`, payload);

        // Delete any existing images the owner removed in edit mode
        for (const imgId of removedImageIds) {
          try {
            await axios.delete(`${API_URL}/products/delete-image/${imgId}`);
          } catch (delErr) {
            console.warn(`Failed removing old image ${imgId}:`, delErr?.message);
          }
        }
      } else {
        // Step 1 (Add Mode): Create product (with attributes atomically)
        const res = await axios.post(`${API_URL}/products`, payload);
        productId = res.data?.productId;
      }

      // Step 2: Upload newly picked images if any
      const newImagesToUpload = images.filter((img) => !img?.isExisting);
      let imageUploadSuccess = true;
      let imageUploadWarning = "";

      if (newImagesToUpload.length > 0 && productId) {
        let uploaded = false;

        // Pipeline 1: Base64 JSON Upload (Most reliable on Android, no content provider/permission quirks)
        const base64List = newImagesToUpload
          .map((item) => {
            if (typeof item === "object" && item.base64) {
              const mime = item.type || "image/jpeg";
              return `data:${mime};base64,${item.base64}`;
            }
            return null;
          })
          .filter(Boolean);

        if (base64List.length > 0) {
          console.log(`=== Uploading ${base64List.length} Base64 Images for Product ID: ${productId} ===`);
          try {
            const b64Res = await axios.post(`${API_URL}/products/upload-base64-images/${productId}`, {
              images: base64List,
            });
            if (b64Res.status >= 200 && b64Res.status < 300) {
              console.log("Base64 image upload succeeded:", b64Res.data);
              uploaded = true;
            }
          } catch (b64Err) {
            console.warn("Base64 image upload error, attempting FormData fallback:", b64Err?.message);
          }
        }

        // Pipeline 2: Multipart FormData fallback (if Base64 was not available or failed)
        if (!uploaded) {
          const formData = new FormData();
          newImagesToUpload.forEach((item, index) => {
            const rawUri = typeof item === "string" ? item : item.uri;
            let uploadUri = rawUri;
            if (Platform.OS === "android" && !uploadUri.startsWith("content://") && !uploadUri.startsWith("file://")) {
              uploadUri = `file://${uploadUri}`;
            } else if (Platform.OS === "ios") {
              uploadUri = uploadUri.replace("file://", "");
            }

            let fileName = (typeof item === "object" && item.fileName) ? item.fileName : rawUri.split("/").pop();
            if (!fileName || !fileName.match(/\.(jpg|jpeg|png|webp)$/i)) {
              const ext = (typeof item === "object" && item.type === "image/png") ? ".png" : ".jpg";
              fileName = `prod_${productId}_${Date.now()}_${index}${ext}`;
            }

            const fileType = (typeof item === "object" && item.type) ? item.type : "image/jpeg";

            formData.append("images", {
              uri: uploadUri,
              name: fileName,
              type: fileType,
            });
          });

          const endpoints = [`${API_URL}/products/upload-images/${productId}`];

          for (const ep of endpoints) {
            try {
              console.log("Trying image upload to endpoint:", ep);
              const uploadResponse = await fetch(ep, {
                method: "POST",
                body: formData,
                headers: {
                  Accept: "application/json",
                },
              });

              if (uploadResponse.ok) {
                const uploadResult = await uploadResponse.json();
                console.log("Image upload success:", uploadResult);
                uploaded = true;
                break;
              } else {
                const errText = await uploadResponse.text();
                imageUploadWarning = `Server returned status ${uploadResponse.status}`;
              }
            } catch (netErr) {
              imageUploadWarning = netErr?.message || "Network request failed";
            }
          }
        }

        if (!uploaded) {
          imageUploadSuccess = false;
        }
      }

      if (newImagesToUpload.length > 0 && !imageUploadSuccess) {
        Alert.alert(
          isEditMode ? "⚠️ Product Updated (Image Notice)" : "⚠️ Product Created (Image Notice)",
          `Product details were saved, but new images could not be uploaded (${imageUploadWarning}).`,
          [{ text: "OK", onPress: () => navigate(isEditMode ? "/my-adds" : "/home") }]
        );
      } else {
        Alert.alert(
          "✅ Success!",
          isEditMode
            ? "Your product has been updated successfully!"
            : "Your product has been listed successfully with images!",
          [{ text: "OK", onPress: () => navigate(isEditMode ? "/my-adds" : "/home") }]
        );
      }
    } catch (error) {
      const msg = error.response?.data?.message || error.response?.data || error.message;
      console.error("Submit Error:", msg);
      Alert.alert("❌ Error", `Failed to submit product.\n\n${msg}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <TouchableOpacity style={styles.backBtn} onPress={() => navigate(-1)}>
            <ArrowLeft size={24} color="#111827" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>{isEditMode ? "Edit Product" : "Add Product"}</Text>
        </View>

        {/* Category Selection */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categoryScroll}
        >
          {categories.map((cat) => {
            const Icon = getCategoryIcon(cat.categoryName);
            const isSelected = selectedCategory === cat.categoryId;
            return (
              <TouchableOpacity
                key={cat.categoryId}
                onPress={() => handleCategorySelect(cat.categoryId)}
                style={[styles.catItem, isSelected && styles.catItemActive]}
              >
                <Icon size={18} color={isSelected ? "#9333EA" : "#9CA3AF"} style={{ marginRight: 8 }} />
                <Text style={[styles.catText, isSelected && styles.catTextActive]}>{cat.categoryName}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {loadingExisting ? (
        <View style={styles.emptyState}>
          <ActivityIndicator size="large" color="#9333EA" />
          <Text style={[styles.emptyDesc, { marginTop: 12 }]}>Loading product details...</Text>
        </View>
      ) : !selectedCategory ? (
        <View style={styles.emptyState}>
          <View style={styles.emptyIconBox}>
            <Package size={48} color="#9333EA" />
          </View>
          <Text style={styles.emptyTitle}>Select a Category</Text>
          <Text style={styles.emptyDesc}>
            Choose a category from the tabs above to start adding your product
          </Text>
        </View>
      ) : (
        <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.formScroll}>

          {/* Sub-Category Dropdown */}
          <View style={styles.card}>
            <Text style={styles.inputLabel}>Sub-Category *</Text>
            <TouchableOpacity
              style={styles.pickerBtn}
              onPress={() => setShowSubModal(!showSubModal)}
            >
              <Text style={styles.pickerText} numberOfLines={1}>
                {selectedSubCategoryName || "Select Type (e.g. Laptop)"}
              </Text>
              <ChevronDown size={20} color="#9CA3AF" />
            </TouchableOpacity>

            {showSubModal && (
              <View style={styles.subGrid}>
                {subCategories.map((sub) => {
                  const id = sub.categoryId || sub.attributeId;
                  const name = sub.categoryName || sub.name;
                  return (
                    <TouchableOpacity
                      key={id}
                      style={[
                        styles.subItem,
                        selectedSubCategoryId === id && styles.subItemActive
                      ]}
                      onPress={() => handleSubCategorySelect(id, name)}
                    >
                      <Text style={[
                        styles.subText,
                        selectedSubCategoryId === id && styles.subTextActive
                      ]}>
                        {name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </View>

          {/* Dynamic Product Attributes From Database */}
          {loadingAttributes ? (
            <ActivityIndicator color="#9333EA" style={{ marginVertical: 20 }} />
          ) : (
            categoryAttributes.map((attr) => (
              <View key={attr.attributeId} style={styles.card}>
                <Text style={styles.inputLabel}>{attr.name} *</Text>
                {attr.type === "dropdown" ? (
                  <>
                    <TouchableOpacity
                      style={styles.pickerBtn}
                      onPress={() =>
                        setActiveAttrModal(
                          activeAttrModal === attr.attributeId
                            ? null
                            : attr.attributeId
                        )
                      }
                    >
                      <Text style={styles.pickerText} numberOfLines={1}>
                        {selectedAttributes[attr.attributeId] ||
                          `Select ${attr.name}`}
                      </Text>
                      <ChevronDown size={20} color="#9CA3AF" />
                    </TouchableOpacity>

                    {activeAttrModal === attr.attributeId && (
                      <View style={styles.subGrid}>
                        {(
                          (attr.attributesList && attr.attributesList.trim() !== "")
                            ? attr.attributesList.split(",").map((s) => s.trim())
                            : (ATTRIBUTE_OPTIONS[attr.name] || ["No Options"])
                        ).map((opt) => (
                          <TouchableOpacity
                            key={opt}
                            style={[
                              styles.subItem,
                              selectedAttributes[attr.attributeId] === opt && styles.subItemActive,
                            ]}
                            onPress={() => {
                              setSelectedAttributes({
                                ...selectedAttributes,
                                [attr.attributeId]: opt,
                              });
                              setActiveAttrModal(null);
                            }}
                          >
                            <Text
                              style={[
                                styles.subText,
                                selectedAttributes[attr.attributeId] === opt && styles.subTextActive,
                              ]}
                            >
                              {opt}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    )}
                  </>
                ) : (
                  <View>
                    <TextInput
                      style={styles.textInput}
                      placeholder={`Enter ${attr.name}`}
                      value={selectedAttributes[attr.attributeId] || ""}
                      onChangeText={(text) => {
                        setSelectedAttributes({
                          ...selectedAttributes,
                          [attr.attributeId]: text,
                        });
                      }}
                      placeholderTextColor="#9CA3AF"
                    />
                  </View>
                )}
              </View>
            ))
          )}

          {/* Images */}
          <View style={styles.card}>
            <Text style={styles.inputLabel}>Product Images (Max 5)</Text>
            <View style={styles.imageGrid}>
              {images.map((img, idx) => {
                const imgUri = typeof img === "string" ? img : img.uri;
                return (
                  <View key={idx} style={styles.imageBox}>
                    <Image source={{ uri: imgUri }} style={styles.uploadedImg} />
                    <TouchableOpacity style={styles.removeImgBtn} onPress={() => removeImage(idx)}>
                      <X size={12} color="#FFFFFF" />
                    </TouchableOpacity>
                  </View>
                );
              })}
              {images.length < 5 && (
                <TouchableOpacity style={styles.uploadBtn} onPress={handleImageUpload}>
                  <Upload size={24} color="#9CA3AF" />
                  <Text style={styles.uploadLabel}>Upload</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>

          {/* Title & Desc */}
          <View style={styles.card}>
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Product Title</Text>
              <TextInput
                placeholder="e.g., Gaming Laptop RTX 3060"
                value={title}
                onChangeText={setTitle}
                style={styles.textInput}
                placeholderTextColor="#9CA3AF"
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Description</Text>
              <TextInput
                placeholder="Describe your product in detail..."
                value={description}
                onChangeText={setDescription}
                style={[styles.textInput, styles.textArea]}
                placeholderTextColor="#9CA3AF"
                multiline
                numberOfLines={4}
              />
            </View>
          </View>

          {/* Price & Condition */}
          <View style={styles.card}>
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Price per Day (PKR)</Text>
              <View style={styles.priceInputBox}>
                <Text style={styles.currencyLabel}>Rs.</Text>
                <TextInput
                  placeholder="0"
                  value={price}
                  onChangeText={setPrice}
                  keyboardType="numeric"
                  style={styles.priceInput}
                  placeholderTextColor="#9CA3AF"
                />
              </View>
            </View>

            <View style={styles.inputGroup}>
              <View style={styles.conditionHeader}>
                <Text style={[styles.inputLabel, { marginBottom: 0 }]}>Condition</Text>
                <Text style={styles.conditionValue}>{condition}/10</Text>
              </View>
              <Slider
                style={styles.slider}
                minimumValue={1}
                maximumValue={10}
                step={1}
                value={condition}
                onValueChange={setCondition}
                minimumTrackTintColor="#9333EA"
                maximumTrackTintColor="#E5E7EB"
                thumbTintColor="#9333EA"
              />
              <View style={styles.sliderLabels}>
                <Text style={styles.sliderSubText}>Poor</Text>
                <Text style={styles.sliderSubText}>Excellent</Text>
              </View>
            </View>
          </View>

          {/* City / Location & Map Radius Selection */}
          <View style={styles.card}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
              <Text style={[styles.inputLabel, { flex: 1, marginRight: 8, marginBottom: 0 }]}>
                Product Location & Radius *
              </Text>
              <TouchableOpacity
                style={styles.openMapBtn}
                onPress={() => setShowMapPicker(true)}
              >
                <MapPin size={14} color="#9333EA" style={{ marginRight: 4 }} />
                <Text style={styles.openMapBtnText}>Open Map</Text>
              </TouchableOpacity>
            </View>

            {/* Pinned Location Card */}
            <TouchableOpacity
              style={styles.locationSummaryBox}
              onPress={() => setShowMapPicker(true)}
            >
              <View style={styles.locationPinIcon}>
                <Navigation size={18} color="#9333EA" />
              </View>
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text style={styles.locationAddressText} numberOfLines={1}>
                  {locationAddress || selectedCity || "Rawalpindi, Pakistan"}
                </Text>
                <Text style={styles.locationCoordsText}>
                  Coordinates: {productLat.toFixed(4)}, {productLng.toFixed(4)} • Radius: {productRadiusKm} km
                </Text>
              </View>
              <View style={styles.mapTapBadge}>
                <Text style={styles.mapTapBadgeText}>Edit</Text>
              </View>
            </TouchableOpacity>

            {/* Quick Radius Selector */}
            <View style={{ marginTop: 12 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                <Text style={styles.subLabel}>Availability / Delivery Radius:</Text>
                <Text style={styles.radiusBadgeText}>{productRadiusKm} km</Text>
              </View>
              <View style={styles.radiusChipsRow}>
                {[2, 3, 4, 5, 10].map((r) => (
                  <TouchableOpacity
                    key={r}
                    style={[
                      styles.radiusChipSmall,
                      productRadiusKm === r && styles.radiusChipSmallActive,
                    ]}
                    onPress={() => setProductRadiusKm(r)}
                  >
                    <Text
                      style={[
                        styles.radiusChipSmallText,
                        productRadiusKm === r && styles.radiusChipSmallTextActive,
                      ]}
                    >
                      {r} km
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* City Preset Dropdown Toggle */}
            <TouchableOpacity
              style={[styles.pickerBtn, { marginTop: 12 }]}
              onPress={() => setShowCityDropdown(!showCityDropdown)}
            >
              <Text style={styles.pickerText} numberOfLines={1}>City Preset: {selectedCity}</Text>
              <ChevronDown size={18} color="#9CA3AF" />
            </TouchableOpacity>

            {showCityDropdown && (
              <View style={styles.subGrid}>
                {pakistaniCities.map((c) => (
                  <TouchableOpacity
                    key={c}
                    style={[
                      styles.subItem,
                      selectedCity === c && styles.subItemActive
                    ]}
                    onPress={() => {
                      setSelectedCity(c);
                      setLocationAddress(`${c}, Pakistan`);
                      const coords = getCityCoords(c);
                      setProductLat(coords.latitude);
                      setProductLng(coords.longitude);
                      setShowCityDropdown(false);
                    }}
                  >
                    <Text style={[
                      styles.subText,
                      selectedCity === c && styles.subTextActive
                    ]}>
                      {c}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>

          {/* Toggle */}
          <View style={styles.card}>
            <View style={styles.toggleRow}>
              <View style={{ flex: 1, marginRight: 12 }}>
                <Text style={styles.toggleTitle}>Available Immediately</Text>
                <Text style={styles.toggleDesc}>Item is ready to rent right away</Text>
              </View>
              <Switch
                value={availableImmediately}
                onValueChange={setAvailableImmediately}
                trackColor={{ false: "#E5E7EB", true: "#9333EA" }}
                thumbColor="#FFFFFF"
              />
            </View>
          </View>

          {/* Submit */}
          <TouchableOpacity
            style={[styles.submitBtn, isSubmitting && { opacity: 0.65 }]}
            onPress={handleSubmit}
            disabled={isSubmitting}
          >
            {isSubmitting ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.submitBtnText}>
                {isEditMode ? "Update Product" : "Submit Listing"}
              </Text>
            )}
          </TouchableOpacity>
        </ScrollView>
      )}

      {/* Interactive Map & Radius Picker Modal */}
      <LocationMapPicker
        visible={showMapPicker}
        onClose={() => setShowMapPicker(false)}
        initialLocation={{
          latitude: productLat,
          longitude: productLng,
          radiusKm: productRadiusKm,
          address: locationAddress,
          city: selectedCity || userCity || "Rawalpindi",
        }}
        onSelectLocation={(loc) => {
          setProductLat(loc.latitude);
          setProductLng(loc.longitude);
          setProductRadiusKm(loc.radiusKm);
          setLocationAddress(loc.address);
          const lower = loc.address.toLowerCase();
          for (const c of pakistaniCities) {
            if (lower.includes(c.toLowerCase())) {
              setSelectedCity(c);
              break;
            }
          }
        }}
        mode="select"
        autoLocate={!isEditMode}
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
    backgroundColor: "#FFFFFF",
    paddingTop: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#F3F4F6",
  },
  headerTop: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    marginBottom: 14,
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
    fontSize: 20,
    fontWeight: "bold",
    color: "#111827",
  },
  categoryScroll: {
    paddingHorizontal: 20,
    paddingBottom: 15,
    gap: 12,
  },
  catItem: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F9FAFB",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: "#F3F4F6",
  },
  catItemActive: {
    backgroundColor: "#F5F3FF",
    borderColor: "#9333EA",
  },
  catText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#6B7280",
  },
  catTextActive: {
    color: "#4C1D95",
  },
  emptyState: {
    flex: 1,
    padding: 32,
    justifyContent: "center",
    alignItems: "center",
  },
  emptyIconBox: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: "#F5F3FF",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 24,
  },
  emptyTitle: {
    fontSize: 22,
    fontWeight: "bold",
    color: "#4C1D95",
    marginBottom: 12,
  },
  emptyDesc: {
    fontSize: 14,
    color: "#6B7280",
    textAlign: "center",
    lineHeight: 20,
  },
  formScroll: {
    padding: 20,
    paddingBottom: 40,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    padding: 24,
    marginBottom: 20,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 5,
  },
  inputLabel: {
    fontSize: 14,
    fontWeight: "bold",
    color: "#374151",
    marginBottom: 12,
  },
  pickerBtn: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#F9FAFB",
    paddingHorizontal: 16,
    height: 56,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  pickerText: {
    flex: 1,
    marginRight: 8,
    fontSize: 15,
    color: "#111827",
  },
  subGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 12,
  },
  subItem: {
    backgroundColor: "#F3F4F6",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  subItemActive: {
    backgroundColor: "#9333EA",
  },
  subText: {
    fontSize: 12,
    color: "#4B5563",
    fontWeight: "500",
  },
  subTextActive: {
    color: "#FFFFFF",
  },
  imageGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  imageBox: {
    width: "31%",
    aspectRatio: 1,
    borderRadius: 12,
    overflow: "hidden",
    position: "relative",
  },
  uploadedImg: {
    width: "100%",
    height: "100%",
  },
  removeImgBtn: {
    position: "absolute",
    top: 4,
    right: 4,
    backgroundColor: "rgba(239, 68, 68, 0.8)",
    width: 20,
    height: 20,
    borderRadius: 10,
    justifyContent: "center",
    alignItems: "center",
  },
  uploadBtn: {
    width: "31%",
    aspectRatio: 1,
    borderWidth: 2,
    borderStyle: "dashed",
    borderColor: "#D1D5DB",
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#F9FAFB",
  },
  uploadLabel: {
    fontSize: 10,
    color: "#9CA3AF",
    marginTop: 4,
    fontWeight: "600",
  },
  inputGroup: {
    marginBottom: 20,
  },
  textInput: {
    backgroundColor: "#F9FAFB",
    borderRadius: 16,
    paddingHorizontal: 16,
    height: 56,
    fontSize: 15,
    color: "#111827",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  textArea: {
    height: 120,
    textAlignVertical: "top",
    paddingVertical: 16,
  },
  priceInputBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F9FAFB",
    borderRadius: 16,
    paddingHorizontal: 16,
    height: 56,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  currencyLabel: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#6B7280",
    marginRight: 8,
  },
  priceInput: {
    flex: 1,
    fontSize: 16,
    fontWeight: "bold",
    color: "#111827",
  },
  conditionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  conditionValue: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#9333EA",
  },
  slider: {
    width: "100%",
    height: 40,
  },
  sliderLabels: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  sliderSubText: {
    fontSize: 12,
    color: "#9CA3AF",
  },
  toggleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  toggleTitle: {
    fontSize: 15,
    fontWeight: "bold",
    color: "#111827",
  },
  toggleDesc: {
    fontSize: 12,
    color: "#6B7280",
    marginTop: 2,
  },
  submitBtn: {
    backgroundColor: "#9333EA",
    height: 64,
    borderRadius: 20,
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#9333EA",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 8,
    marginTop: 10,
  },
  submitBtnText: {
    color: "#FFFFFF",
    fontSize: 18,
    fontWeight: "bold",
  },
  openMapBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F3E8FF",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#E9D5FF",
  },
  openMapBtnText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#9333EA",
  },
  locationSummaryBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F9FAFB",
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  locationPinIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#F3E8FF",
    justifyContent: "center",
    alignItems: "center",
  },
  locationAddressText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#1F2937",
  },
  locationCoordsText: {
    fontSize: 11,
    color: "#6B7280",
    marginTop: 2,
  },
  mapTapBadge: {
    backgroundColor: "#F3E8FF",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  mapTapBadgeText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#9333EA",
  },
  subLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: "#4B5563",
  },
  radiusBadgeText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#9333EA",
  },
  radiusChipsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 6,
  },
  radiusChipSmall: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 6,
    marginHorizontal: 2,
    borderRadius: 8,
    backgroundColor: "#F3F4F6",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  radiusChipSmallActive: {
    backgroundColor: "#9333EA",
    borderColor: "#7C3AED",
  },
  radiusChipSmallText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#4B5563",
  },
  radiusChipSmallTextActive: {
    color: "#FFFFFF",
  },
});
